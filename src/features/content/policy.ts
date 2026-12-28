export function sourceIsEligible(source: {
  verified: boolean;
  shareable: boolean;
  deletedAt: Date | null;
}): boolean {
  return source.verified && source.shareable && source.deletedAt === null;
}
export function metadataAfterEdit() {
  return { verified: false, shareable: false };
}
