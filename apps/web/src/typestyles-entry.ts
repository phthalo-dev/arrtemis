// Everything that registers TypeStyles CSS, imported for its side effects. `@typestyles/vite`
// extracts this module to one static stylesheet on `vite build` (zero runtime); in dev the same
// imports inject at runtime with HMR. `@var-ui/core/styles` is the TypeStyles source of
// `@var-ui/core/styles.css` (recipes, document globals, default theme), so the prebuilt CSS file
// is not imported as well: it would ship every rule twice.
import '@var-ui/core/styles';
import '@arrtemis/theme';
import './styles/app.js';
