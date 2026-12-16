import TeamManager from "@/components/TeamManager";

/** Team accounts and roles. The Main Admin manages every role; a Super Admin manages Managers and below. */
export default function AdminStaffPage() {
  return <TeamManager />;
}
