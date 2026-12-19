export interface ClusterTier {
  max: number;
  className: string;
  color: string;
}

export const CLUSTER_TIERS: readonly ClusterTier[] = [
  { max: 9, className: "cluster-small", color: "#10B981" },
  { max: 50, className: "cluster-medium", color: "#F59E0B" },
  { max: Infinity, className: "cluster-large", color: "#64748B" },
] as const;

export const MAX_VIEWPORT_JOBS = 2000;

export function getClusterTier(count: number): ClusterTier {
  for (const tier of CLUSTER_TIERS) {
    if (count <= tier.max) {
      return tier;
    }
  }
  return CLUSTER_TIERS[CLUSTER_TIERS.length - 1]!;
}
