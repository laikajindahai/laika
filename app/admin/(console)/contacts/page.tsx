import ListingsAdmin from "@/components/admin/ListingsAdmin";

// The contacts page shows only the imported directory listings (real data from public sources).
export default function AdminContactsPage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-8">
      <ListingsAdmin />
    </main>
  );
}
