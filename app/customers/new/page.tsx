"use client";
import AppShell from "@/components/AppShell";
import CustomerForm from "@/components/CustomerForm";

export default function NewCustomerPage() {
  return (
    <AppShell>
      <h1 className="text-2xl font-bold mb-4">Add customer</h1>
      <CustomerForm />
    </AppShell>
  );
}
