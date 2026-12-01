include(FetchContent)

function(atlas_archive file_name remote_url output)
    if(ATLAS_DOWNLOAD_CACHE AND EXISTS "${ATLAS_DOWNLOAD_CACHE}/${file_name}")
        set(${output} "${ATLAS_DOWNLOAD_CACHE}/${file_name}" PARENT_SCOPE)
    else()
        set(${output} "${remote_url}" PARENT_SCOPE)
    endif()
endfunction()

atlas_archive(sqlite-amalgamation-3540100.zip
    https://www.sqlite.org/2026/sqlite-amalgamation-3540100.zip sqlite_url)
FetchContent_Declare(sqlite_amalgamation
    URL "${sqlite_url}"
    URL_HASH SHA256=0a9c8e34352dad46006aa82836d5383bff9dc6bc9ce5a60553c05aa30e6ad1f9
    DOWNLOAD_EXTRACT_TIMESTAMP TRUE)
FetchContent_MakeAvailable(sqlite_amalgamation)
add_library(atlas_sqlite STATIC "${sqlite_amalgamation_SOURCE_DIR}/sqlite3.c")
target_include_directories(atlas_sqlite SYSTEM PUBLIC "${sqlite_amalgamation_SOURCE_DIR}")
target_compile_definitions(atlas_sqlite PRIVATE SQLITE_THREADSAFE=1 SQLITE_OMIT_LOAD_EXTENSION=1 SQLITE_DQS=0)
if(UNIX)
    find_package(Threads REQUIRED)
    target_link_libraries(atlas_sqlite PRIVATE Threads::Threads ${CMAKE_DL_LIBS} m)
endif()

if(ATLAS_BUILD_DESKTOP)
    atlas_archive(json-3.12.0.tar.gz
        https://github.com/nlohmann/json/archive/55f93686c01528224f448c19128836e7df245f72.tar.gz json_url)
    set(JSON_BuildTests OFF CACHE BOOL "" FORCE)
    set(JSON_Install OFF CACHE BOOL "" FORCE)
    FetchContent_Declare(nlohmann_json
        URL "${json_url}"
        URL_HASH SHA256=67f4cdd9ca930c9c1e130af4a437c7fc98fab77a2846fc2d2a14b4943831f8ef
        DOWNLOAD_EXTRACT_TIMESTAMP TRUE)
    FetchContent_MakeAvailable(nlohmann_json)

    atlas_archive(webview-0.12.0.tar.gz
        https://github.com/webview/webview/archive/3ab4b5d722438fc8a13e6ca830c5e2372d19a01d.tar.gz webview_url)
    set(WEBVIEW_BUILD_TESTS OFF CACHE BOOL "" FORCE)
    set(WEBVIEW_BUILD_SHARED_LIBRARY OFF CACHE BOOL "" FORCE)
    set(WEBVIEW_BUILD_STATIC_LIBRARY OFF CACHE BOOL "" FORCE)
    set(WEBVIEW_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
    set(WEBVIEW_BUILD_DOCS OFF CACHE BOOL "" FORCE)
    set(WEBVIEW_ENABLE_CHECKS OFF CACHE BOOL "" FORCE)
    set(WEBVIEW_INSTALL_TARGETS OFF CACHE BOOL "" FORCE)
    set(WEBVIEW_MSWEBVIEW2_VERSION "1.0.1150.38" CACHE STRING "Pinned WebView2 SDK" FORCE)
    atlas_archive(microsoft-webview2-1.0.1150.38.nupkg
        https://www.nuget.org/api/v2/package/Microsoft.Web.WebView2/1.0.1150.38 webview2_url)
    FetchContent_Declare(microsoft_web_webview2
        URL "${webview2_url}"
        URL_HASH SHA256=921c004bd1764b585496b2eb3eec0a59a9a98e698246f1d9a3f1c08d1d84ebd5
        DOWNLOAD_EXTRACT_TIMESTAMP TRUE)
    FetchContent_Declare(webview
        URL "${webview_url}"
        URL_HASH SHA256=3668dca249ce182803fe886c9c9e8e27d2c278a52a647198b947ed9d415019d5
        DOWNLOAD_EXTRACT_TIMESTAMP TRUE)
    FetchContent_MakeAvailable(webview)
    include("${CMAKE_CURRENT_LIST_DIR}/patch-webview.cmake")
    atlas_patch_webview("${webview_SOURCE_DIR}")
endif()
