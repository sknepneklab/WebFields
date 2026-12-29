# The engine alone. It needs only a C++17 compiler and no library.
# The same file builds it natively and, through emcmake, for WebAssembly.

cmake_minimum_required(VERSION 3.16)
project(WebFields CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE Release)
endif()

set(SRC ${CMAKE_CURRENT_SOURCE_DIR}/engine/src)
add_library(webfields STATIC ${SRC}/fft.cpp ${SRC}/model.cpp ${SRC}/scalar.cpp ${SRC}/rods.cpp ${SRC}/nematic.cpp ${SRC}/channel.cpp)
target_include_directories(webfields PUBLIC ${SRC})
target_compile_options(webfields PUBLIC -Wall -Wextra $<$<CONFIG:Release>:-O3> -fno-math-errno)

if(EMSCRIPTEN)
  target_compile_options(webfields PUBLIC -fwasm-exceptions -msimd128)
  target_link_options(webfields PUBLIC -fwasm-exceptions -sALLOW_MEMORY_GROWTH=1 -sSTACK_SIZE=1MB)
endif()

enable_testing()
add_executable(engine_tests engine/tests/test_engine.cpp)
target_link_libraries(engine_tests webfields)
add_test(NAME engine COMMAND engine_tests)

if(EMSCRIPTEN)
  target_link_options(engine_tests PRIVATE -sEXIT_RUNTIME=1)
  # The module for the web page: webfields.mjs and webfields.wasm
  add_executable(webfields_module engine/bindings/bindings.cpp)
  set_target_properties(webfields_module PROPERTIES OUTPUT_NAME webfields SUFFIX .mjs)
  target_link_libraries(webfields_module webfields embind)
  target_link_options(webfields_module PRIVATE
    -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createWebFields -sENVIRONMENT=web,worker,node -sFILESYSTEM=0)
endif()
