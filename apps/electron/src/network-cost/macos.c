#include <Network/Network.h>
#include <dispatch/dispatch.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(int argc, char **argv) {
    const int watch = argc > 1 && strcmp(argv[1], "--watch") == 0;
    nw_path_monitor_t monitor = nw_path_monitor_create();
    if (!monitor) return 1;
    nw_path_monitor_set_queue(monitor, dispatch_get_main_queue());
    nw_path_monitor_set_update_handler(monitor, ^(nw_path_t path) {
        if (watch) {
            puts("changed");
            fflush(stdout);
            return;
        }
        if (nw_path_get_status(path) == nw_path_status_satisfied) {
            puts(nw_path_is_expensive(path) || nw_path_is_constrained(path)
                     ? "metered" : "unmetered");
        }
        exit(0);
    });
    nw_path_monitor_start(monitor);
    if (watch) {
        dispatch_async(dispatch_get_global_queue(QOS_CLASS_UTILITY, 0), ^{
            // End the monitor when the parent closes the pipe.
            while (getchar() != EOF) {}
            exit(0);
        });
    }
    dispatch_main();
}
