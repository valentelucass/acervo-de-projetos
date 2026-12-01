add_library(atlas_backend STATIC
    src/domain/world.cpp
    src/domain/cabinet.cpp
    src/domain/simulation.cpp
)
add_library(atlas::backend ALIAS atlas_backend)
target_include_directories(atlas_backend PUBLIC "${CMAKE_CURRENT_SOURCE_DIR}/include")
target_compile_features(atlas_backend PUBLIC cxx_std_20)
set_target_properties(atlas_backend PROPERTIES CXX_EXTENSIONS OFF)
