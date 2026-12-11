"use client";
import { useParams } from "next/navigation";
import AppShell from "@/components/AppShell";
import CustomerForm from "@/components/CustomerForm";

export default function EditCustomerPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <AppShell>
      <h1 className="text-2xl font-bold mb-4">Edit customer</h1>
      <CustomerForm customerId={id} />
    </AppShell>
  );
}
