# Coach as home: one view for activities and the coach

## Intent

The Activities tab and the Coach tab become one view.
The activity list stays on the left.
When no activity is open, the right pane shows the coach.
Opening an activity, from the list or from the calendar, puts it where the coach was.
Closing the activity brings the coach back.

## Approaches

- **Coach inside the activities view (picked).** The coach renders in the right pane of `ActivitiesView`, where "Select an activity" is today. The list is built once and keeps its filters and scroll position.
- **Two views switched with CSS.** Rejected: the list would be built twice, or would need tricks to keep its state.

## Design

### Tabs and addresses

- The tabs become "Coach" (first) and "Overview". The "Activities" tab goes away.
- `#/` shows the list and the coach.
- `#/a/<id>` shows the list and the activity.
- `#/coach` redirects to `#/`.
- `#/list` is new and only matters on phones.

### Wide screens

- The first activity no longer opens by itself.
- An open activity has an X button in its header. Esc also closes it.
- If the chart is zoomed, the first Esc resets the zoom, the next one closes.
- Closing goes to `#/`. The list keeps its filters and scroll position.
- j/k move through the list as before. With no activity open, the first press opens the first activity of the list.

### Calendar

- The "+" links and the activity link in the session dialog both open the activity in the pane.
- Following the link from the dialog closes the dialog.

### Phones (760 px and below)

- You land on the coach.
- An icon button in the header opens the list (`#/list`).
- Tapping an activity opens it full screen.
- The back button returns to where you came from: the list or the coach.

### Layout checks

- Check the coach next to the list at 1100, 1280 and 1440 px.
- Fix what gets cramped, for example by stacking the goals and change-note cards at a wider breakpoint.

## Non-goals

- No change to the Overview tab.
- No change to what the coach or the activity detail show.

## Left to the builder

- The icon of the phone list button.
- The exact place of the X in the activity header.
