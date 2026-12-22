# Folio (Win32 Edition) — Windows 95 through Windows 11
# Copyright (C) 2026 Andrew D. Harris <andrew2325@gmail.com> with the help of Gemini
# SPDX-License-Identifier: GPL-3.0-or-later
#
# Cross-compile on Linux/Raspberry Pi:
#   sudo apt install gcc-mingw-w64-i686
#   make
#
# Native MinGW32 on Windows:
#   make CC=gcc WINDRES=windres

TARGET   := folio.exe
CC       ?= i686-w64-mingw32-gcc
WINDRES  ?= i686-w64-mingw32-windres

BUILD_DIR := build

SRCS := main.c pipeline_win32.c
OBJS := $(patsubst %.c,$(BUILD_DIR)/%.o,$(SRCS)) $(BUILD_DIR)/folio_res.o

# Target i486 + Win95 ANSI APIs + PE subsystem 4.0 (Windows 95 -> Windows 11)
CFLAGS += -std=c99 -Os -march=i486 -Wall -Wextra -Wno-unused-parameter \
          -DWIN32_LEAN_AND_MEAN -DWINVER=0x0400 -D_WIN32_WINDOWS=0x0400 \
          -fno-exceptions -ffunction-sections -fdata-sections

LDFLAGS += -mwindows -static-libgcc \
           -Wl,--subsystem,windows:4.0 -Wl,--gc-sections -s

LDLIBS  += -luser32 -lgdi32 -lcomdlg32 -lcomctl32 -lshell32 -ladvapi32

.PHONY: all clean

all: $(TARGET)

$(TARGET): $(OBJS)
	$(CC) $(LDFLAGS) -o $@ $^ $(LDLIBS)

$(BUILD_DIR)/%.o: %.c resource.h pipeline_win32.h | $(BUILD_DIR)
	$(CC) $(CFLAGS) -c $< -o $@

$(BUILD_DIR)/folio_res.o: folio.rc resource.h folio.ico | $(BUILD_DIR)
	$(WINDRES) -O coff $< -o $@

$(BUILD_DIR):
	mkdir -p $(BUILD_DIR)

clean:
	rm -rf $(BUILD_DIR) $(TARGET)
