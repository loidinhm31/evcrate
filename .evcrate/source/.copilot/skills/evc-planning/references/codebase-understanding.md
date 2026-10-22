# Codebase Understanding Phase

## Use current relevant evidence

Read the project's actual installed development rules and relevant repository documentation/conventions first. Typical sources are codebase summary, code standards and system architecture; design guidelines matter only for design work. Do not require a nonexistent `docs/development-rules.md` or read every document irrespective of scope.

Supplied scout reports may replace discovery only when their paths, interfaces and assumptions still match current source and the requested decision. Re-read changed or unsupported slices; no blanket report-presence skip or three-day freshness threshold.

Scope known files inline. Use targeted read-only scouting only for a genuinely unmapped boundary or a read set too large to handle directly. Independent scouts need disjoint scopes, exact report ownership and terminal completion before synthesis. Do not duplicate discovery already answered by current context.

### Environment Analysis
- Review development environment setup
- Inspect documented configuration contracts without opening or copying secret values
- Identify required dependencies
- Understand build and deployment processes

### Pattern Recognition
- Study existing patterns in codebase
- Identify conventions and architectural decisions
- Note consistency in implementation approaches
- Understand error handling patterns

### Integration Planning
- Identify how new features integrate with existing architecture
- Map dependencies between components
- Understand data flow and state management
- Consider backward compatibility

## Best Practices

- Start with documentation before diving into code
- Use scouts for targeted file discovery
- Document patterns found for consistency
- Note any inconsistencies or technical debt
- Consider impact on existing features
