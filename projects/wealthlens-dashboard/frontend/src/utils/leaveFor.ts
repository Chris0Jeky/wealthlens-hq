/** Load an address from the server, leaving the running app. Its own file so tests can watch it. */
export function leaveFor(address: string): void {
  window.location.assign(address)
}
