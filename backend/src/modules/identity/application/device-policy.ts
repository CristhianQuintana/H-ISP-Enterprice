export function enrollmentDecision(activeInstallIds: readonly string[], installId: string, maxDevices: number): 'same' | 'allowed' | 'blocked' {
  if (activeInstallIds.includes(installId)) return 'same';
  return activeInstallIds.length < maxDevices ? 'allowed' : 'blocked';
}
