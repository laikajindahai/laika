import ListingsAdmin from "@/components/admin/ListingsAdmin";

// The contacts page shows only the imported directory listings (real data from public sources).
export default function AdminContactsPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 md:px-6">
      <ListingsAdmin />
    </div>
  );
}
