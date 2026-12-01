# Local fix for webview 0.12.0 (3ab4b5d722438fc8a13e6ca830c5e2372d19a01d).
# Release resolved/rejected native-call Promises instead of retaining every snapshot.
# Only the verified FetchContent copy inside this build tree may be modified.
function(atlas_patch_webview source_directory)
    file(REAL_PATH "${CMAKE_BINARY_DIR}" binary_root)
    file(REAL_PATH "${source_directory}" source_root)
    cmake_path(IS_PREFIX binary_root "${source_root}" NORMALIZE inside_build)
    if(NOT inside_build)
        message(FATAL_ERROR "The webview patch may only modify a source copy inside the build directory.")
    endif()

    set(header "${source_root}/core/include/webview/webview.h")
    if(NOT EXISTS "${header}")
        message(FATAL_ERROR "Cannot find the pinned webview header: ${header}")
    endif()
    set(original_hash b1ff6e11431d031e5f7917e5301f4bcdf3910a2763a0720abfd291994eee7f7b)
    set(patched_hash e28ed6b03adb86b8be7b72c816c823a5f8c2971418d400d799c60e07673c8e71)
    file(READ "${header}" source)
    # CMake text writes use platform line endings. Verify equivalent LF/CRLF text.
    string(REPLACE "\r\n" "\n" source "${source}")
    string(SHA256 actual_hash "${source}")
    if(actual_hash STREQUAL patched_hash)
        return()
    endif()
    if(NOT actual_hash STREQUAL original_hash)
        message(FATAL_ERROR "Unexpected webview header content; review the Promise cleanup patch before continuing.")
    endif()

    set(lookup [=[      var promise = _promises[id];\n\]=])
    set(cleanup [=[      var promise = _promises[id];\n\
      delete _promises[id];\n\]=])
    string(REPLACE "${lookup}" "${cleanup}" patched "${source}")
    string(SHA256 candidate_hash "${patched}")
    if(NOT candidate_hash STREQUAL patched_hash)
        message(FATAL_ERROR "The webview Promise cleanup patch did not produce the expected verified content.")
    endif()
    file(WRITE "${header}" "${patched}")
    message(STATUS "Applied webview 0.12.0 native Promise cache cleanup")
endfunction()
