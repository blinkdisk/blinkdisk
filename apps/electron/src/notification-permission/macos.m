#import <Foundation/Foundation.h>
#import <UserNotifications/UserNotifications.h>
#include <node_api.h>

// UserNotifications calls its completion handlers on a background queue.
static void resolve(napi_env env, napi_value unused, void *deferred, void *state) {
    if (!env) return;
    napi_value value;
    if (napi_create_string_utf8(env, state, NAPI_AUTO_LENGTH, &value) == napi_ok)
        napi_resolve_deferred(env, deferred, value);
}

static void finish(napi_threadsafe_function callback, const char *state) {
    if (napi_call_threadsafe_function(callback, (void *)state, napi_tsfn_nonblocking)
        != napi_closing)
        napi_release_threadsafe_function(callback, napi_tsfn_release);
}

static const char *permission(UNNotificationSettings *settings) {
    if (!settings) return "unavailable";
    switch (settings.authorizationStatus) {
        case UNAuthorizationStatusAuthorized:
            return "authorized";
        case UNAuthorizationStatusDenied:
            return "denied";
        case UNAuthorizationStatusNotDetermined:
        case UNAuthorizationStatusProvisional:
            // Provisional approval still permits a prompt for regular alerts.
            return "notDetermined";
        default:
            return "unavailable";
    }
}

static napi_value check(napi_env env, napi_callback_info info) {
    size_t count = 1;
    napi_value flag, name, promise;
    bool request = false;
    napi_deferred deferred;
    napi_threadsafe_function callback;
    if (napi_get_cb_info(env, info, &count, &flag, NULL, NULL) != napi_ok ||
        count != 1 || napi_get_value_bool(env, flag, &request) != napi_ok ||
        napi_create_string_utf8(env, "notificationPermission", NAPI_AUTO_LENGTH, &name) != napi_ok ||
        napi_create_promise(env, &deferred, &promise) != napi_ok)
        return NULL;

    if (napi_create_threadsafe_function(env, NULL, NULL, name, 0, 1, NULL, NULL,
                                        deferred, resolve, &callback) != napi_ok) {
        resolve(env, NULL, deferred, "unavailable");
        return promise;
    }

    @try {
        UNUserNotificationCenter *center = UNUserNotificationCenter.currentNotificationCenter;
        if (!center) {
            finish(callback, "unavailable");
        } else if (request) {
            [center requestAuthorizationWithOptions:UNAuthorizationOptionAlert |
                                                    UNAuthorizationOptionSound |
                                                    UNAuthorizationOptionBadge
                                  completionHandler:^(BOOL granted, NSError *error) {
                finish(callback, error ? "unavailable" : granted ? "authorized" : "denied");
            }];
        } else {
            [center getNotificationSettingsWithCompletionHandler:^(UNNotificationSettings *settings) {
                finish(callback, permission(settings));
            }];
        }
    } @catch (NSException *exception) {
        finish(callback, "unavailable");
    }
    return promise;
}

NAPI_MODULE_INIT() {
    napi_value fn;
    if (napi_create_function(env, "permission", NAPI_AUTO_LENGTH, check, NULL, &fn) != napi_ok)
        return NULL;
    return fn;
}
