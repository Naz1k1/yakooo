package com.yakooo.desktop;

import java.nio.charset.StandardCharsets;

import com.sun.jna.Function;
import com.sun.jna.Native;
import com.sun.jna.NativeLibrary;
import com.sun.jna.Pointer;
import javafx.scene.layout.Region;
import javafx.scene.paint.Color;
import javafx.stage.Stage;

final class MacTitleBar {

    private static final System.Logger LOG = System.getLogger(MacTitleBar.class.getName());

    private MacTitleBar() {
    }

    static void matchBackground(Stage stage, Region surface) {
        if (!System.getProperty("os.name", "").startsWith("Mac")) {
            return;
        }
        surface.applyCss();
        var background = surface.getBackground();
        if (background == null || background.getFills().isEmpty()
                || !(background.getFills().getFirst().getFill() instanceof Color color)) {
            return;
        }
        try {
            Cocoa.tintWindow(stage.getTitle(), color);
        } catch (RuntimeException | LinkageError unavailable) {
            LOG.log(System.Logger.Level.DEBUG, "Native title bar styling unavailable", unavailable);
        }
    }

    private static final class Cocoa {
        private static final NativeLibrary OBJC = NativeLibrary.getInstance("objc");
        private static final Function CLASS = OBJC.getFunction("objc_getClass");
        private static final Function SELECTOR = OBJC.getFunction("sel_registerName");
        private static final Function SEND = OBJC.getFunction("objc_msgSend");

        private static void tintWindow(String title, Color color) {
            if (!flag(type("NSThread"), "isMainThread")) {
                return;
            }
            Pointer window = findWindow(title);
            if (window == null) {
                return;
            }
            String appearanceName = color.getBrightness() < 0.5 ? "NSAppearanceNameDarkAqua" : "NSAppearanceNameAqua";
            Pointer appearance = object(type("NSAppearance"), "appearanceNamed:", string(appearanceName));
            Pointer background = object(type("NSColor"), "colorWithSRGBRed:green:blue:alpha:",
                    color.getRed(), color.getGreen(), color.getBlue(), color.getOpacity());
            SEND.invokeVoid(message(window, "setAppearance:", appearance));
            SEND.invokeVoid(message(window, "setBackgroundColor:", background));
            SEND.invokeVoid(message(window, "setTitlebarAppearsTransparent:", (byte) 1));
            if (flag(window, "respondsToSelector:", selector("setTitlebarSeparatorStyle:"))) {
                // NSTitlebarSeparatorStyleNone
                SEND.invokeVoid(message(window, "setTitlebarSeparatorStyle:", 1L));
            }
        }

        private static Pointer findWindow(String title) {
            Pointer application = object(type("NSApplication"), "sharedApplication");
            Pointer windows = object(application, "windows");
            Pointer requestedTitle = string(title);
            long count = SEND.invokeLong(message(windows, "count"));
            for (long index = 0; index < count; index++) {
                Pointer window = object(windows, "objectAtIndex:", index);
                if (flag(object(window, "title"), "isEqualToString:", requestedTitle)) {
                    return window;
                }
            }
            return null;
        }

        private static Pointer string(String value) {
            return object(type("NSString"), "stringWithUTF8String:", Native.toByteArray(value, StandardCharsets.UTF_8));
        }

        private static Pointer type(String name) {
            return CLASS.invokePointer(new Object[]{name});
        }

        private static Pointer selector(String name) {
            return SELECTOR.invokePointer(new Object[]{name});
        }

        private static Pointer object(Pointer receiver, String method, Object... arguments) {
            return SEND.invokePointer(message(receiver, method, arguments));
        }

        private static boolean flag(Pointer receiver, String method, Object... arguments) {
            return ((Number) SEND.invoke(byte.class, message(receiver, method, arguments))).byteValue() != 0;
        }

        private static Object[] message(Pointer receiver, String method, Object... values) {
            Object[] arguments = new Object[values.length + 2];
            arguments[0] = receiver;
            arguments[1] = selector(method);
            System.arraycopy(values, 0, arguments, 2, values.length);
            return arguments;
        }
    }
}
