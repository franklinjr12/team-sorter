# Team Sorter

## Automated Coverage

Run all tests:

```bash
node --test
```

Integration scenarios are in `tests/integration/app-flow.test.js` and cover:
- Paste-to-generate flow
- Shuffle-again behavior
- Clear/reset behavior
- Validation rendering and recovery
- Responsive breakpoint checks from `styles.css`

## Manual Verification Checklist

Use a local static server (for example `python3 -m http.server`) and open `index.html`.

### Desktop Pass (1280x800 or wider)

1. Paste `Alex, Jordan, Taylor, Morgan` into participant names.
Expected: `Valid participants: 4`, `Generate Teams` enabled.
2. Click `Generate Teams`.
Expected: Results summary shows `Generated 2 teams from 4 participants (2 teams).`; two team cards render; `Shuffle Again` is visible.
3. Click `Shuffle Again`.
Expected: team composition/order changes while results remain visible.
4. Click `Clear`.
Expected: names input clears and is focused; summary resets to `No teams generated yet.`; team cards disappear; `Shuffle Again` hides.
5. Open browser DevTools console and repeat the actions above.
Expected: no console errors.

### Mobile Pass (390x844)

1. Set viewport to 390x844 in DevTools device mode.
Expected: controls and results stack in one column; action buttons remain usable at full width.
2. Generate teams with at least 6 names.
Expected: teams render in a single-column card stack on mobile.
3. Trigger a validation case (for example one name only, or team count `2.5`) and click generate.
Expected: inline field errors and validation summary are visible and readable without layout overlap.
4. Open browser DevTools console during these actions.
Expected: no console errors.
