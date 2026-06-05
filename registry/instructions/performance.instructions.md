## <!-- Adapted for React Native mobile performance -->

applyTo: "src/\*\*"
description: "Performance optimization guidelines for the React Native app — covers rendering, list performance, memory management, and bundle size."

---

# Performance Guidelines

Apply the repository-wide guidance from `../copilot-instructions.md` to all code.

## Rendering

- Avoid unnecessary re-renders by keeping component state granular and colocated.
- Use `useMemo` for expensive derived computations; use `useCallback` for handlers passed to memoized children or FlatList `renderItem`.
- Do not wrap every function in `useCallback` — only when it prevents measurable re-renders.
- Avoid inline object/array literals in JSX props (e.g., `style={{ flex: 1 }}`) inside lists — define them in `StyleSheet.create()`.

## List Performance

- Use `FlatList` or `SectionList` for long lists — never render large arrays with `.map()` inside `ScrollView`.
- Provide `keyExtractor` with stable, unique keys.
- Use `getItemLayout` when items have fixed height to skip measurement.
- Set `windowSize`, `maxToRenderPerBatch`, and `initialNumToRender` for large datasets.
- Extract `renderItem` functions outside the component or memoize them to avoid recreation on every render.

## Images & Assets

- Use appropriately sized images — do not load full-resolution images for thumbnails.
- Prefer vector icons (SVG via the design system) over raster images where possible.
- Use Lottie animations (`lottie-react-native`) for complex animations instead of frame-by-frame GIFs.

## Memory Management

- Clean up subscriptions, timers, and event listeners in `useEffect` cleanup functions.
- Avoid retaining large data structures in component state after they are no longer needed.
- Use `lodash.cloneDeep` sparingly — prefer shallow copies when deep cloning is not required.

## Navigation & Screen Lifecycle

- Use `useIsFocused()` or `useFocusEffect()` to defer work until the screen is visible.
- Avoid heavy computations in screen mount effects — defer non-critical work.
- Unmount screens that are no longer in the navigation stack when appropriate.

## Redux

- Keep selectors simple — avoid creating new objects/arrays in selectors (causes unnecessary re-renders).
- Use the `cacheService.js` HOF to deduplicate parallel API requests and cache responses with TTL.
- Batch related state updates in a single dispatch when possible to reduce render cycles.

## Bundle Size

- Do not add large dependencies for small utility needs — check if lodash or existing utils cover it.
- Use dynamic imports or lazy loading for screens that are not immediately needed.
- Audit bundle size periodically — large bundles increase app startup time on low-end devices.

## Profiling

- Use React DevTools Profiler to identify unnecessary re-renders.
- Use Flipper or the React Native Performance Monitor for frame rate and memory analysis.
- Use Firebase Performance Monitoring (already integrated) for real-world metrics.
- Measure before optimizing — avoid premature optimization that complicates code.
