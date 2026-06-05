---
applyTo: "**"
description: "design system mcp instructions"
---

# Design System MCP Guidelines

## Always Check the Design System First

Before creating any new UI component or building any UI element, **always search the design system MCP tools** to check if a suitable component already exists.

The design system MCP is available under the namespace `design-system-mcp`.

Use the available MCP endpoints and tools in this namespace to discover components, props, usage patterns, and related components.

## Workflow

### When creating a new component or UI element

1. **Search the design system** using `search_components` or `list_components` before writing any custom code.
2. If a matching component exists, **use it** — do not re-implement it from scratch.
3. Use `get_component` to retrieve full props, usage guidelines, and examples.
4. Use `get_component_usage_snippet` for ready-to-use code examples.
5. Use `get_component_props` to understand all available props.
6. Use `get_related_components` to discover companion components that may also be needed.

### When you encounter an existing import from a design system

If a component import already comes from a design system library:

1. **Use the MCP tool to look up that component** — call `get_component` with the component name.
2. Check available props, defaults, and usage guidelines before modifying how it's used.
3. Use `get_component_from_code` if you have a code snippet and want to identify which design system component it maps to.

## Tool Usage Examples

```
// Search for a component by feature/name
mcp_design-system_search_components({ query: "button" })

// Get full details of a known component
mcp_design-system_get_component({ name: "Accordion" })

// Get props only
mcp_design-system_get_component_props({ name: "Accordion" })

// Get a usage snippet
mcp_design-system_get_component_usage_snippet({ name: "Accordion" })

// Find related components
mcp_design-system_get_related_components({ name: "Accordion" })

// Identify a component from existing code
mcp_design-system_get_component_from_code({ code: "<Accordion theme=\"dark\" ...>" })

```

## Key Rules

- **Never build a custom component if a design system equivalent exists.**
- **Always prefer design system components**; they are maintained, accessible, and consistent with the product design language.
- When a design system component _almost_ fits but needs minor adjustments, use its `className` or `children` props to extend it rather than replacing it.
- If neither design system has a matching component, document why a custom component was needed in a comment.
