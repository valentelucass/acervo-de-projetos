#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif

#include "bridge.hpp"
#include "resources/resource.h"

#include <webview/webview.h>
#include <windows.h>
#include <shellapi.h>

#include <filesystem>
#include <cstdlib>
#include <fstream>
#include <iostream>
#include <iterator>
#include <memory>
#include <stdexcept>
#include <string>
#include <string_view>
#include <utility>

namespace {
constexpr std::wstring_view trusted_origin = L"https://atlas.local/";
// SDK interface IDs, explicitly represented for both MSVC and MinGW toolchains.
constexpr IID unknown_interface{0x00000000, 0x0000, 0x0000, {0xc0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x46}};
constexpr IID mapping_interface{0xa0d6df20, 0x3b92, 0x416d, {0xaa, 0x0c, 0x43, 0x7a, 0x9c, 0x72, 0x78, 0x57}};
constexpr IID navigation_interface{0x9adbe429, 0xf36d, 0x432b, {0x9d, 0xdc, 0xf8, 0x88, 0x1f, 0xbd, 0x76, 0xe3}};
constexpr IID popup_interface{0xd4c185fe, 0xc81c, 0x4989, {0x97, 0xaf, 0x2d, 0x3f, 0xa7, 0xab, 0x56, 0x51}};
constexpr IID loaded_interface{0xd33a35bf, 0x1c49, 0x4f98, {0x93, 0xab, 0x00, 0x6e, 0x05, 0x33, 0xfe, 0x1c}};
constexpr IID title_interface{0xf5f2b923, 0x953e, 0x4042, {0x9f, 0x95, 0xf3, 0xa1, 0x18, 0xe1, 0xaf, 0xd4}};
constexpr std::wstring_view smoke_ready_title = L"Atlas of Influence [native-smoke-ready]";

template <typename Interface> struct ComRelease {
    void operator()(Interface* instance) const noexcept {
        if (instance != nullptr) {
            instance->Release();
        }
    }
};
template <typename Interface>
using ComOwner = std::unique_ptr<Interface, ComRelease<Interface>>;

struct ComTaskFree {
    void operator()(wchar_t* value) const noexcept { CoTaskMemFree(value); }
};
using ComString = std::unique_ptr<wchar_t, ComTaskFree>;

void check(HRESULT status, const char* operation) {
    if (FAILED(status)) {
        throw std::runtime_error(std::string(operation) + " failed (HRESULT " +
                                 std::to_string(static_cast<long>(status)) + ").");
    }
}

void check(webview_error_t status, const char* operation) {
    if (WEBVIEW_FAILED(status)) {
        throw std::runtime_error(std::string(operation) + " failed; check the WebView2 runtime.");
    }
}

template <typename Interface> class ComHandler : public Interface {
public:
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID iid, void** object) override {
        if (object == nullptr) {
            return E_POINTER;
        }
        *object = nullptr;
        if (IsEqualIID(iid, unknown_interface) || IsEqualIID(iid, interface_id_)) {
            *object = static_cast<Interface*>(this);
            AddRef();
            return S_OK;
        }
        return E_NOINTERFACE;
    }
    ULONG STDMETHODCALLTYPE AddRef() override { return static_cast<ULONG>(InterlockedIncrement(&references_)); }
    ULONG STDMETHODCALLTYPE Release() override {
        const auto remaining = static_cast<ULONG>(InterlockedDecrement(&references_));
        if (remaining == 0) {
            delete this;
        }
        return remaining;
    }

protected:
    explicit ComHandler(IID interface_id) : interface_id_(interface_id) {}
    virtual ~ComHandler() = default;

private:
    volatile LONG references_{1};
    IID interface_id_;
};

class NavigationGuard final : public ComHandler<ICoreWebView2NavigationStartingEventHandler> {
public:
    NavigationGuard() : ComHandler(navigation_interface) {}
    HRESULT STDMETHODCALLTYPE Invoke(ICoreWebView2*, ICoreWebView2NavigationStartingEventArgs* args) override {
        LPWSTR raw = nullptr;
        const auto status = args->get_Uri(&raw);
        const ComString uri(raw);
        const bool allowed = SUCCEEDED(status) && uri && std::wstring_view(uri.get()).starts_with(trusted_origin);
        return args->put_Cancel(allowed ? FALSE : TRUE);
    }
};

class PopupGuard final : public ComHandler<ICoreWebView2NewWindowRequestedEventHandler> {
public:
    PopupGuard() : ComHandler(popup_interface) {}
    HRESULT STDMETHODCALLTYPE Invoke(ICoreWebView2*, ICoreWebView2NewWindowRequestedEventArgs* args) override {
        return args->put_Handled(TRUE);
    }
};

struct WebviewDestroy {
    void operator()(void* window) const noexcept {
        if (window != nullptr) {
            static_cast<void>(webview_destroy(window));
        }
    }
};
using NativeWindow = std::unique_ptr<void, WebviewDestroy>;

struct SmokeState {
    webview_t window{};
    bool document_loaded{};
    bool bridge_roundtrip{};
    int exit_code{1};
    UINT_PTR timer{};
};
thread_local SmokeState* current_smoke = nullptr;

void finish_if_ready(SmokeState* smoke) {
    if (smoke != nullptr && smoke->document_loaded && smoke->bridge_roundtrip) {
        smoke->exit_code = 0;
        std::cout << "Native smoke: local document, WebView2 window and JS/C++ Promise round-trip passed.\n";
        static_cast<void>(webview_terminate(smoke->window));
    }
}

void CALLBACK smoke_timeout(HWND, UINT, UINT_PTR timer, DWORD) {
    KillTimer(nullptr, timer);
    if (current_smoke != nullptr) {
        current_smoke->timer = 0;
        std::cerr << "Native smoke timed out before local document/bridge readiness.\n";
        static_cast<void>(webview_terminate(current_smoke->window));
    }
}

class LoadObserver final : public ComHandler<ICoreWebView2NavigationCompletedEventHandler> {
public:
    explicit LoadObserver(SmokeState& smoke) : ComHandler(loaded_interface), smoke_(smoke) {}
    HRESULT STDMETHODCALLTYPE Invoke(ICoreWebView2*, ICoreWebView2NavigationCompletedEventArgs* args) override {
        BOOL success = FALSE;
        const auto status = args->get_IsSuccess(&success);
        if (FAILED(status) || success == FALSE) {
            std::cerr << "Native smoke failed to load the packaged local document.\n";
            static_cast<void>(webview_terminate(smoke_.window));
            return S_OK;
        }
        smoke_.document_loaded = true;
        finish_if_ready(&smoke_);
        return S_OK;
    }

private:
    SmokeState& smoke_;
};

class SmokeReplyObserver final : public ComHandler<ICoreWebView2DocumentTitleChangedEventHandler> {
public:
    explicit SmokeReplyObserver(SmokeState& smoke) : ComHandler(title_interface), smoke_(smoke) {}
    HRESULT STDMETHODCALLTYPE Invoke(ICoreWebView2* core, IUnknown*) override {
        LPWSTR raw = nullptr;
        const auto status = core->get_DocumentTitle(&raw);
        const ComString title(raw);
        if (SUCCEEDED(status) && title && std::wstring_view(title.get()) == smoke_ready_title) {
            smoke_.bridge_roundtrip = true;
            finish_if_ready(&smoke_);
        }
        return S_OK;
    }

private:
    SmokeState& smoke_;
};

struct BrowserHooks {
    ICoreWebView2* core{};
    EventRegistrationToken navigation{};
    EventRegistrationToken frames{};
    EventRegistrationToken popup{};
    EventRegistrationToken loaded{};
    EventRegistrationToken title{};
    bool has_navigation{};
    bool has_frames{};
    bool has_popup{};
    bool has_loaded{};
    bool has_title{};

    ~BrowserHooks() {
        if (has_navigation) { core->remove_NavigationStarting(navigation); }
        if (has_frames) { core->remove_FrameNavigationStarting(frames); }
        if (has_popup) { core->remove_NewWindowRequested(popup); }
        if (has_loaded) { core->remove_NavigationCompleted(loaded); }
        if (has_title) { core->remove_DocumentTitleChanged(title); }
    }
};

struct BridgeContext {
    atlas::desktop::CommandBridge& bridge;
    ICoreWebView2* core;
};

bool is_trusted_document(ICoreWebView2* core) {
    LPWSTR raw = nullptr;
    const auto status = core->get_Source(&raw);
    const ComString source(raw);
    return SUCCEEDED(status) && source && std::wstring_view(source.get()).starts_with(trusted_origin);
}

struct ActiveBridge {
    BridgeContext context;
    webview_t window;
};

void active_command_callback(const char* id, const char* arguments, void* opaque) {
    auto& active = *static_cast<ActiveBridge*>(opaque);
    auto& context = active.context;
    std::string response;
    if (!is_trusted_document(context.core)) {
        response = R"({"ok":false,"error":"Commands are restricted to the packaged local application."})";
    } else if (arguments == nullptr) {
        response = R"({"ok":false,"error":"Missing command arguments."})";
    } else {
        response = context.bridge.dispatch(arguments);
    }
    static_cast<void>(webview_return(active.window, id, 0, response.c_str()));
}

std::filesystem::path local_app_directory() {
    const auto* local_app_data = _wgetenv(L"LOCALAPPDATA");
    if (local_app_data == nullptr || *local_app_data == L'\0') {
        throw std::runtime_error("LOCALAPPDATA is unavailable; cannot choose a safe local save directory.");
    }
    return std::filesystem::path(local_app_data) / L"atlas-of-influence";
}

std::filesystem::path frontend_directory() {
    std::wstring executable(32768, L'\0');
    const auto length = GetModuleFileNameW(nullptr, executable.data(), static_cast<DWORD>(executable.size()));
    if (length == 0 || length >= executable.size()) {
        throw std::runtime_error("Cannot locate the desktop executable.");
    }
    executable.resize(length);
    auto packaged = std::filesystem::path(executable).parent_path() / "frontend";
    if (std::filesystem::is_regular_file(packaged / "index.html")) {
        return std::filesystem::canonical(packaged);
    }
    return std::filesystem::canonical(std::filesystem::path(ATLAS_FRONTEND_DIST));
}

void validate_frontend(const std::filesystem::path& directory) {
    const auto index = directory / "index.html";
    if (!std::filesystem::is_regular_file(index)) {
        throw std::runtime_error("Build frontend/dist before launching the desktop host.");
    }
    std::ifstream input(index);
    const std::string document{std::istreambuf_iterator<char>(input), std::istreambuf_iterator<char>()};
    if (document.find("Content-Security-Policy") == std::string::npos) {
        throw std::runtime_error("The packaged frontend must declare a Content-Security-Policy.");
    }
    bool has_javascript = false;
    for (const auto& file : std::filesystem::recursive_directory_iterator(directory)) {
        if (file.is_regular_file() && file.path().extension() == ".js") {
            has_javascript = true;
            break;
        }
    }
    if (!has_javascript) {
        throw std::runtime_error("The packaged frontend has no built JavaScript bundle.");
    }
}

void apply_window_icons(webview_t window) {
    auto* native_window = static_cast<HWND>(
        webview_get_native_handle(window, WEBVIEW_NATIVE_HANDLE_KIND_UI_WINDOW));
    if (native_window == nullptr) {
        return;
    }
    const auto instance = GetModuleHandleW(nullptr);
    const auto load_icon = [instance](int width, int height) {
        // Shared executable resources belong to Windows; do not destroy these handles.
        return static_cast<HICON>(LoadImageW(instance, MAKEINTRESOURCEW(IDI_ATLAS), IMAGE_ICON,
            width, height, LR_DEFAULTCOLOR | LR_SHARED));
    };
    const auto large = load_icon(GetSystemMetrics(SM_CXICON), GetSystemMetrics(SM_CYICON));
    const auto small = load_icon(GetSystemMetrics(SM_CXSMICON), GetSystemMetrics(SM_CYSMICON));
    if (large != nullptr) {
        SendMessageW(native_window, WM_SETICON, ICON_BIG, reinterpret_cast<LPARAM>(large));
    }
    if (small != nullptr) {
        SendMessageW(native_window, WM_SETICON, ICON_SMALL, reinterpret_cast<LPARAM>(small));
    }
}

int run_application(bool smoke_mode) {
    const auto distribution = frontend_directory();
    validate_frontend(distribution);
    const auto app_directory = local_app_directory();
    const auto webview_directory = app_directory / L"webview";
    std::filesystem::create_directories(webview_directory);
    if (SetEnvironmentVariableW(L"WEBVIEW2_USER_DATA_FOLDER", webview_directory.c_str()) == FALSE) {
        throw std::runtime_error("Cannot configure the local WebView2 cache.");
    }

    atlas::desktop::CommandBridge bridge(app_directory / L"saves" / L"autosave.sqlite", !smoke_mode);
    NativeWindow window(webview_create(0, nullptr));
    if (!window) {
        throw std::runtime_error("Cannot create the native window. Install Microsoft Edge WebView2 Runtime.");
    }
    check(webview_set_title(window.get(), "Atlas of Influence"), "Set window title");
    apply_window_icons(window.get());
    check(webview_set_size(window.get(), 1440, 900, WEBVIEW_HINT_NONE), "Set window size");
    check(webview_set_size(window.get(), 1000, 640, WEBVIEW_HINT_MIN), "Set minimum window size");

    auto* controller = static_cast<ICoreWebView2Controller*>(
        webview_get_native_handle(window.get(), WEBVIEW_NATIVE_HANDLE_KIND_BROWSER_CONTROLLER));
    if (controller == nullptr) {
        throw std::runtime_error("The native WebView2 controller is unavailable.");
    }
    ICoreWebView2* raw_core = nullptr;
    check(controller->get_CoreWebView2(&raw_core), "Get WebView2 browser");
    ComOwner<ICoreWebView2> core(raw_core);

    ICoreWebView2_3* raw_mapping = nullptr;
    check(core->QueryInterface(mapping_interface, reinterpret_cast<void**>(&raw_mapping)),
          "Get local virtual-host support");
    ComOwner<ICoreWebView2_3> mapping(raw_mapping);
    check(mapping->SetVirtualHostNameToFolderMapping(L"atlas.local", distribution.c_str(),
        COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_DENY_CORS), "Map packaged frontend");

    ICoreWebView2Settings* raw_settings = nullptr;
    check(core->get_Settings(&raw_settings), "Get WebView2 settings");
    ComOwner<ICoreWebView2Settings> settings(raw_settings);
    check(settings->put_AreDefaultContextMenusEnabled(FALSE), "Disable browser context menu");
    check(settings->put_IsZoomControlEnabled(FALSE), "Reserve zoom for the map");
    check(settings->put_AreDefaultScriptDialogsEnabled(FALSE), "Disable browser script dialogs");

    SmokeState smoke{window.get()};
    BrowserHooks hooks{core.get()};
    ComOwner<ICoreWebView2NavigationStartingEventHandler> navigation(new NavigationGuard());
    check(core->add_NavigationStarting(navigation.get(), &hooks.navigation), "Guard navigation");
    hooks.has_navigation = true;
    check(core->add_FrameNavigationStarting(navigation.get(), &hooks.frames), "Guard frame navigation");
    hooks.has_frames = true;
    ComOwner<ICoreWebView2NewWindowRequestedEventHandler> popup(new PopupGuard());
    check(core->add_NewWindowRequested(popup.get(), &hooks.popup), "Block new browser windows");
    hooks.has_popup = true;

    ActiveBridge active{{bridge, core.get()}, window.get()};
    check(webview_bind(window.get(), "atlas_command", active_command_callback, &active), "Bind native commands");
    if (smoke_mode) {
        ComOwner<ICoreWebView2NavigationCompletedEventHandler> observer(new LoadObserver(smoke));
        check(core->add_NavigationCompleted(observer.get(), &hooks.loaded), "Observe smoke document load");
        hooks.has_loaded = true;
        ComOwner<ICoreWebView2DocumentTitleChangedEventHandler> reply(new SmokeReplyObserver(smoke));
        check(core->add_DocumentTitleChanged(reply.get(), &hooks.title), "Observe Promise smoke reply");
        hooks.has_title = true;
        check(webview_init(window.get(), R"JS(
window.addEventListener('load', () => {
  setTimeout(() => {
    if (typeof window.atlas_command === 'function') {
      window.atlas_command({apiVersion: 1, command: 'get_snapshot'}).then(response => {
        if (response && response.ok === true && response.snapshot.apiVersion === 1 &&
            typeof response.snapshot.seed === 'string') {
          document.title = 'Atlas of Influence [native-smoke-ready]';
        }
      }).catch(() => {});
    }
  }, 100);
}, {once: true});
)JS"), "Install smoke handshake");
        current_smoke = &smoke;
        smoke.timer = SetTimer(nullptr, 0, 15000, smoke_timeout);
        if (smoke.timer == 0) {
            current_smoke = nullptr;
            throw std::runtime_error("Cannot start the smoke validation timeout.");
        }
    }

    check(webview_navigate(window.get(), "https://atlas.local/index.html"), "Open packaged frontend");
    const auto run_status = webview_run(window.get());
    if (smoke.timer != 0) { KillTimer(nullptr, smoke.timer); }
    current_smoke = nullptr;
    check(run_status, "Run native window");
    check(webview_unbind(window.get(), "atlas_command"), "Unbind native commands");
    return smoke_mode ? smoke.exit_code : 0;
}
} // namespace

int WINAPI WinMain(HINSTANCE, HINSTANCE, LPSTR, int) {
    bool smoke = false;
    try {
        int count = 0;
        auto* arguments = CommandLineToArgvW(GetCommandLineW(), &count);
        if (arguments == nullptr) {
            throw std::runtime_error("Cannot parse desktop arguments.");
        }
        bool valid = true;
        for (int index = 1; index < count; ++index) {
            if (std::wstring_view(arguments[index]) == L"--smoke" && !smoke) {
                smoke = true;
            } else {
                valid = false;
            }
        }
        LocalFree(arguments);
        if (!valid) {
            throw std::invalid_argument("Usage: atlas_desktop.exe [--smoke]");
        }
        return run_application(smoke);
    } catch (const std::exception& error) {
        std::cerr << "Atlas of Influence desktop error: " << error.what() << '\n';
        if (!smoke) {
            MessageBoxA(nullptr, error.what(), "Atlas of Influence", MB_OK | MB_ICONERROR);
        }
        return 1;
    }
}
