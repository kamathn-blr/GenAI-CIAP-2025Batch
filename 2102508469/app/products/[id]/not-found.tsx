import Link from "next/link";
import { Search, PackageX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function ProductNotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[65vh] max-w-2xl items-center px-4 py-12 sm:px-6">
      <Card className="w-full p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-slate-50 text-slate-500">
          <PackageX className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">
          Product Not Found
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          This product listing could not be resolved from our catalog or has expired
          at the external marketplace provider. Try searching for the product model
          to retrieve fresh live offers.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button variant="emerald" asChild>
            <Link href="/search">
              <Search className="h-4 w-4" />
              Return to Search
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/">Go to Homepage</Link>
          </Button>
        </div>
      </Card>
    </div>
  );
}
