add_library(atlas_native_bridge STATIC bridge.cpp)
target_include_directories(atlas_native_bridge PUBLIC "${CMAKE_CURRENT_SOURCE_DIR}")
target_compile_features(atlas_native_bridge PUBLIC cxx_std_20)
target_link_libraries(atlas_native_bridge PUBLIC atlas::backend atlas::database PRIVATE nlohmann_json::nlohmann_json)
if(COMMAND atlas_target_defaults)
    atlas_target_defaults(atlas_native_bridge)
elseif(TARGET atlas_project_options)
    target_link_libraries(atlas_native_bridge PRIVATE atlas_project_options)
endif()

if(WIN32)
    # Package the same pixel-art mark used by the UI into the Windows executable.
    if(NOT CMAKE_RC_COMPILER)
        get_filename_component(atlas_compiler_directory "${CMAKE_C_COMPILER}" DIRECTORY)
        find_program(ATLAS_RESOURCE_COMPILER
            NAMES windres llvm-windres x86_64-w64-mingw32-windres
            HINTS "${atlas_compiler_directory}" REQUIRED)
        set(CMAKE_RC_COMPILER "${ATLAS_RESOURCE_COMPILER}" CACHE FILEPATH "Windows resource compiler")
    endif()
    enable_language(RC)
    set(ATLAS_ICON_FILE "${CMAKE_CURRENT_SOURCE_DIR}/resources/atlas-icon-v1.ico")
    set(ATLAS_ICON_RESOURCE_HEADER "${CMAKE_CURRENT_SOURCE_DIR}/resources/resource.h")
    configure_file(resources/atlas-desktop.rc.in "${CMAKE_CURRENT_BINARY_DIR}/atlas-desktop.rc" @ONLY)
    set_source_files_properties("${CMAKE_CURRENT_BINARY_DIR}/atlas-desktop.rc"
        PROPERTIES OBJECT_DEPENDS "${ATLAS_ICON_FILE}")
    # Resource compilation has its own flags; C++ warning switches do not apply to windres.
    add_library(atlas_desktop_resources OBJECT "${CMAKE_CURRENT_BINARY_DIR}/atlas-desktop.rc")
    # Preserve strict warnings for our host while treating upstream headers as third-party.
    get_target_property(atlas_webview_target webview::core ALIASED_TARGET)
    if(NOT atlas_webview_target)
        set(atlas_webview_target webview::core)
    endif()
    set_property(TARGET ${atlas_webview_target} PROPERTY SYSTEM TRUE)
    add_executable(atlas_desktop WIN32 main.cpp $<TARGET_OBJECTS:atlas_desktop_resources>)
    target_compile_features(atlas_desktop PRIVATE cxx_std_20)
    target_compile_definitions(atlas_desktop PRIVATE
        NOMINMAX
        ATLAS_FRONTEND_DIST="${PROJECT_SOURCE_DIR}/frontend/dist")
    target_link_libraries(atlas_desktop PRIVATE atlas_native_bridge webview::core shell32 ole32 user32)
    if(COMMAND atlas_target_defaults)
        atlas_target_defaults(atlas_desktop)
    elseif(TARGET atlas_project_options)
        target_link_libraries(atlas_desktop PRIVATE atlas_project_options)
    endif()
endif()

if(BUILD_TESTING)
    add_executable(atlas_bridge_tests bridge-tests.cpp)
    target_compile_features(atlas_bridge_tests PRIVATE cxx_std_20)
    target_link_libraries(atlas_bridge_tests PRIVATE atlas_native_bridge nlohmann_json::nlohmann_json)
    if(COMMAND atlas_target_defaults)
        atlas_target_defaults(atlas_bridge_tests)
    endif()
    add_test(NAME native-bridge-contract COMMAND atlas_bridge_tests)
    find_program(ATLAS_NODE_EXECUTABLE NAMES node node.exe)
    if(ATLAS_NODE_EXECUTABLE)
        add_test(NAME webview-promise-cleanup
            COMMAND "${ATLAS_NODE_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/webview-promise-test.mjs"
                "${webview_SOURCE_DIR}/core/include/webview/webview.h")
    endif()
endif()
