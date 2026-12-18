function AdminStatCard({ title, value, icon, tone = "default" }) {
  const toneClasses = {
    default: "bg-button text-secondary",
    green: "bg-primary text-secondary",
    red: "border border-primary text-primary",
    muted: "bg-primary/10 text-primary",
  };

  return (
    <div className="ui-card rounded-[2rem] p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-bold uppercase text-primary/60">{title}</p>
          <p className="mt-3 text-3xl font-extrabold text-primary">{value}</p>
        </div>
        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-xl ${
            toneClasses[tone] || toneClasses.default
          }`}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}

export default AdminStatCard;
