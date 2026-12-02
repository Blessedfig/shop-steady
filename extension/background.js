// Opens the helper beside the page when the toolbar button is pressed.
// Chrome and Edge: the side panel. Firefox: the sidebar. Nothing else runs in the background.
const B = globalThis.browser || globalThis.chrome;

if (B.sidePanel && B.sidePanel.setPanelBehavior) {
  B.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
} else if (B.sidebarAction && B.action) {
  B.action.onClicked.addListener(() => { B.sidebarAction.toggle(); });
}
