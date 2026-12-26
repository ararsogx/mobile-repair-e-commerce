import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export function ReportsPage() {
  const apiBase = import.meta.env.VITE_API_BASE_URL || '/api/v1';

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Reports &amp; Exports</h1>
      <Card>
        <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-semibold">Sales Orders Export (CSV)</h2>
            <p className="text-sm text-muted-foreground">
              Download recent order transactions, shipping fees, and totals directly from PostgreSQL.
            </p>
          </div>
          <a href={`${apiBase}/admin/reports/sales.csv`} target="_blank" rel="noreferrer">
            <Button>
              <Download className="h-4 w-4" /> Export Sales CSV
            </Button>
          </a>
        </CardContent>
      </Card>
    </div>
  );
}
