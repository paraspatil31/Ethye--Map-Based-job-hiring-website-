import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import { Building2, Plus, Users, Trash2, MapPin, ShieldCheck, ExternalLink } from "lucide-react";
import {
  BUSINESS_TYPE_SLUGS,
  BRAND_MEMBER_ROLES,
  getBusinessTypeLabel,
  type BusinessTypeSlug,
  type BrandMemberRole,
} from "@workspace/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brandsApi, type BrandMember, type BrandWithRole } from "@/api/business";

export function BrandsManager() {
  const [brands, setBrands] = useState<BrandWithRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create brand form
  const [brandName, setBrandName] = useState("");
  const [brandType, setBrandType] = useState<BusinessTypeSlug>("food_cafe");
  const [creatingBrand, setCreatingBrand] = useState(false);

  // Add branch state (keyed by brandId)
  const [branchInputs, setBranchInputs] = useState<
    Record<string, { branchName: string; address: string }>
  >({});

  // Team members state (keyed by brandId)
  const [membersByBrand, setMembersByBrand] = useState<Record<string, BrandMember[]>>({});
  const [memberInputs, setMemberInputs] = useState<
    Record<string, { email: string; role: BrandMemberRole }>
  >({});

  const load = async () => {
    setLoading(true);
    try {
      const res = await brandsApi.listMine();
      setBrands(res.brands || []);
      setError(null);
      // Load members for brands where user is owner or manager
      const memberEntries = await Promise.all(
        (res.brands || [])
          .filter((b) => b.myRole === "owner" || b.myRole === "manager")
          .map(async (b) => {
            try {
              const mRes = await brandsApi.listMembers(b.brand._id);
              return [b.brand._id, mRes.members] as const;
            } catch {
              return [b.brand._id, []] as const;
            }
          })
      );
      const map: Record<string, BrandMember[]> = {};
      for (const [id, list] of memberEntries) {
        map[id] = [...list];
      }
      setMembersByBrand(map);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not load brands");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreateBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandName.trim()) return;
    setCreatingBrand(true);
    setError(null);
    try {
      await brandsApi.create({ name: brandName.trim(), businessType: brandType });
      setBrandName("");
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create brand");
    } finally {
      setCreatingBrand(false);
    }
  };

  const handleAddBranch = async (brandId: string) => {
    const input = branchInputs[brandId];
    if (!input?.branchName?.trim() || !input?.address?.trim()) {
      setError("Branch name and address are required.");
      return;
    }
    setError(null);
    try {
      await brandsApi.createBranch(brandId, {
        branchName: input.branchName.trim(),
        address: input.address.trim(),
      });
      setBranchInputs((prev) => ({ ...prev, [brandId]: { branchName: "", address: "" } }));
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to add branch");
    }
  };

  const handleAddMember = async (brandId: string) => {
    const input = memberInputs[brandId] || { email: "", role: "manager" as BrandMemberRole };
    if (!input.email.trim()) return;
    setError(null);
    try {
      await brandsApi.addMember(brandId, input.email.trim(), input.role);
      setMemberInputs((prev) => ({
        ...prev,
        [brandId]: { email: "", role: "manager" },
      }));
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to add team member");
    }
  };

  const handleRemoveMember = async (brandId: string, userId: string) => {
    setError(null);
    try {
      await brandsApi.removeMember(brandId, userId);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to remove team member");
    }
  };

  return (
    <div className="mt-6 bg-card border border-border rounded-3xl p-6 shadow-sm space-y-5">
      <div>
        <h3 className="text-base font-extrabold text-foreground flex items-center gap-2">
          <Building2 className="w-4 h-4 text-primary" />
          Multi-Branch Brands &amp; Team Accounts
        </h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          For chains and larger businesses: manage shared brand assets, multiple branches, and owner/manager/staff access.
        </p>
      </div>

      {/* Create Brand */}
      <form onSubmit={handleCreateBrand} className="flex flex-wrap gap-2">
        <Input
          placeholder="New Brand Name (e.g. Vashi Brews Chain)"
          value={brandName}
          onChange={(e) => setBrandName(e.target.value)}
          className="bg-secondary/30 rounded-xl text-xs flex-1 min-w-[200px]"
        />
        <select
          value={brandType}
          onChange={(e) => setBrandType(e.target.value as BusinessTypeSlug)}
          className="h-9 rounded-xl border border-input bg-secondary/30 px-3 text-xs font-medium"
        >
          {BUSINESS_TYPE_SLUGS.map((slug) => (
            <option key={slug} value={slug}>
              {getBusinessTypeLabel(slug, "en")}
            </option>
          ))}
        </select>
        <Button type="submit" disabled={creatingBrand} className="rounded-xl text-xs font-bold gap-1">
          <Plus className="w-3.5 h-3.5" />
          {creatingBrand ? "Creating..." : "Create Brand"}
        </Button>
      </form>

      {error && <p className="text-xs text-red-600 font-medium">{error}</p>}

      {loading ? (
        <p className="text-xs text-muted-foreground">Loading brands...</p>
      ) : brands.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No multi-branch brands yet. Create one above if your business has multiple outlets.
        </p>
      ) : (
        <div className="space-y-4">
          {brands.map(({ brand, myRole, branches }) => {
            const members = membersByBrand[brand._id] || [];
            const brIn = branchInputs[brand._id] || { branchName: "", address: "" };
            const memIn = memberInputs[brand._id] || { email: "", role: "manager" as BrandMemberRole };
            const canManageBranches = myRole === "owner" || myRole === "manager";
            const isOwner = myRole === "owner";

            return (
              <div
                key={brand._id}
                className="rounded-2xl border border-border/80 bg-secondary/20 p-4 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-sm text-foreground">{brand.name}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/15 text-primary uppercase">
                      {myRole}
                    </span>
                    {brand.verificationStatus === "verified" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                        <ShieldCheck className="w-3 h-3" /> Verified Brand
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {branches.length} branch{branches.length === 1 ? "" : "es"}
                  </span>
                </div>

                {/* Branches */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-primary" /> Branches
                  </div>
                  {branches.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {branches.map((br) => (
                        <Link
                          key={br._id}
                          href={`/businesses/${br._id}`}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-background border border-border/70 hover:border-primary/50 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-foreground truncate">
                              {br.branchName || br.name}
                            </div>
                            <div className="text-[11px] text-muted-foreground truncate">
                              {br.address}
                            </div>
                          </div>
                          <ExternalLink className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        </Link>
                      ))}
                    </div>
                  )}

                  {canManageBranches && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Input
                        placeholder="Branch (e.g. Nerul Sec 15)"
                        value={brIn.branchName}
                        onChange={(e) =>
                          setBranchInputs((prev) => ({
                            ...prev,
                            [brand._id]: { ...brIn, branchName: e.target.value },
                          }))
                        }
                        className="bg-background rounded-xl text-xs flex-1 min-w-[140px]"
                      />
                      <Input
                        placeholder="Branch Address"
                        value={brIn.address}
                        onChange={(e) =>
                          setBranchInputs((prev) => ({
                            ...prev,
                            [brand._id]: { ...brIn, address: e.target.value },
                          }))
                        }
                        className="bg-background rounded-xl text-xs flex-1 min-w-[180px]"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleAddBranch(brand._id)}
                        className="rounded-xl text-xs font-bold"
                      >
                        + Add Branch
                      </Button>
                    </div>
                  )}
                </div>

                {/* Team Members */}
                {canManageBranches && (
                  <div className="space-y-2 pt-2 border-t border-border/60">
                    <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-primary" /> Team Accounts ({members.length})
                    </div>
                    <div className="space-y-1.5">
                      {members.map((m) => (
                        <div
                          key={m._id}
                          className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-background border border-border/60 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-foreground">
                              {m.userName || m.userEmail}
                            </span>{" "}
                            <span className="text-muted-foreground">({m.userEmail})</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-secondary text-foreground uppercase">
                              {m.role}
                            </span>
                            {isOwner && (
                              <button
                                type="button"
                                onClick={() => handleRemoveMember(brand._id, m.userId)}
                                className="text-muted-foreground hover:text-red-600"
                                aria-label="Remove team member"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {isOwner && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Input
                          type="email"
                          placeholder="Team member email (must have an ethye account)"
                          value={memIn.email}
                          onChange={(e) =>
                            setMemberInputs((prev) => ({
                              ...prev,
                              [brand._id]: { ...memIn, email: e.target.value },
                            }))
                          }
                          className="bg-background rounded-xl text-xs flex-1 min-w-[200px]"
                        />
                        <select
                          value={memIn.role}
                          onChange={(e) =>
                            setMemberInputs((prev) => ({
                              ...prev,
                              [brand._id]: { ...memIn, role: e.target.value as BrandMemberRole },
                            }))
                          }
                          className="h-9 rounded-xl border border-input bg-background px-3 text-xs font-medium"
                        >
                          {BRAND_MEMBER_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleAddMember(brand._id)}
                          className="rounded-xl text-xs font-bold"
                        >
                          + Add Member
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
