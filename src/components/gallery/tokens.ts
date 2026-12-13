// Names only. The live specimen resolves each value in its own CSS context.
export const tokenGroups = [
  { title: 'Actions', kind: 'color', names: ['action-solid-bg', 'action-solid-bg-hover', 'action-solid-bg-active', 'action-solid-fg', 'state-hover', 'state-selected', 'state-selected-hover', 'state-active'] },
  { title: 'Surfaces', kind: 'color', names: ['surface-chrome', 'surface-start', 'surface-sunken', 'surface-top', 'field-surface', 'field-border', 'border-subtle', 'border-default', 'dialog-surface', 'dialog-divider', 'dialog-border', 'scrim'] },
  { title: 'Text', kind: 'color', names: ['text-primary', 'text-secondary', 'text-disabled', 'text-link', 'danger-text', 'warning-text'] },
  { title: 'Typography', kind: 'type', names: ['ui-title', 'ui-body', 'ui-text', 'ui-label', 'ui-meta'] },
  { title: 'Spacing', kind: 'length', names: ['space-1', 'space-2', 'space-3', 'space-4', 'space-5', 'space-6', 'space-8', 'ui-field-gap', 'ui-group-gap'] },
  { title: 'Controls and dialogs', kind: 'length', names: ['control-sm', 'control-md', 'control-lg', 'dialog-section-gap', 'dialog-field-gap', 'dialog-action-gap', 'dialog-gutter', 'dialog-header-height', 'dialog-footer-height', 'popover-gutter'] },
  { title: 'Corners', kind: 'radius', names: ['r-item', 'r-field', 'r-control', 'r-panel', 'r-popover', 'r-dialog'] },
  { title: 'Elevation', kind: 'shadow', names: ['shadow-floating', 'shadow-popover', 'shadow-modal'] },
  { title: 'Motion', kind: 'time', names: ['ui-motion-feedback', 'ui-motion-reveal', 'ui-motion-exit', 'ui-motion-surface', 'ui-motion-layout'] }
] as const;

export function findTokens(query: string, category: string) {
  const literal = query.trim().toLowerCase().match(/^var\(\s*--([a-z0-9-]+)\s*\)$/)?.[1];
  const terms = query.toLowerCase().replace(/var\(|\)|--/g, '').trim().split(/\s+/);
  return tokenGroups.filter(group => !category || group.title === category).map(group => ({
    ...group,
    names: group.names.filter(name => {
      if (literal) return name === literal;
      const text = group.title.toLowerCase() + ' ' + name;
      return terms.every(term => text.includes(term));
    })
  })).filter(group => group.names.length);
}
