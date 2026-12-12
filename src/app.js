import "./config/config.js";
import "./core/dom.js";
import "./core/logger.js";
import "./core/cache.js";
import "./core/error-handler.js";
import "./core/event-bus.js";
import "./core/app-state.js";
import "./utils/utils.js";
import "./ui/ui-components.js";
import "./ui/toast.js";
import "./ui/reactive-ui.js";
import "./ui/accessibility.js";
import "./services/supabase-helpers.js";
import "./auth/auth-helpers.js";
import "./auth/auth-module.js";
import "./songs/songs-module.js";
import "./songs/collections-module.js";
import "./artist/artist-module.js";
import "./player/player-module.js";
import "./player/player-ui-events.js";
import "./upload/upload-module.js";
import "./analytics/analytics-module.js";
import "./bootstrap/init.js";

// Service-worker registration and update handling live in a classic inline
// script in index.html on purpose: if a module in this graph is stale or
// broken, this file never runs, so it must not be where updates are handled.
//
// LAST statement: only reached when every module above downloaded, linked and
// evaluated. The watchdog in index.html uses it to detect a broken boot.
window.__LOVIFY_BOOTED__ = true;
