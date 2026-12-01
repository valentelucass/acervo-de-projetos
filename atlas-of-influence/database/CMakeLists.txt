file(READ "${CMAKE_CURRENT_SOURCE_DIR}/migrations/001_initial.sql" ATLAS_INITIAL_SCHEMA)
file(READ "${CMAKE_CURRENT_SOURCE_DIR}/migrations/002_cabinet.sql" ATLAS_CABINET_MIGRATION)
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS
    "${CMAKE_CURRENT_SOURCE_DIR}/migrations/001_initial.sql"
    "${CMAKE_CURRENT_SOURCE_DIR}/migrations/002_cabinet.sql")
configure_file(src/schema.hpp.in
    "${CMAKE_CURRENT_BINARY_DIR}/generated/atlas/database/schema.hpp" @ONLY)

add_library(atlas_database STATIC src/save_repository.cpp)
add_library(atlas::database ALIAS atlas_database)
target_compile_features(atlas_database PUBLIC cxx_std_20)
target_include_directories(atlas_database
    PUBLIC "${CMAKE_CURRENT_SOURCE_DIR}/include"
    PRIVATE "${CMAKE_CURRENT_BINARY_DIR}/generated")
target_link_libraries(atlas_database PUBLIC atlas::backend PRIVATE atlas_sqlite)
if(COMMAND atlas_target_defaults)
    atlas_target_defaults(atlas_database)
endif()
