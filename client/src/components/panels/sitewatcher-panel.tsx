import { useSiteWatcherSummary, useServiceConfigs } from "@/hooks/use-service-data";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Globe, ExternalLink, CircleHelp } from "lucide-react";

export function SiteWatcherPanel() {
  const { data, isLoading, isError } = useSiteWatcherSummary();
  const { data: configs } = useServiceConfigs();

  const availability = data?.availability ?? null;
  const sampleCount = data?.sampleCount ?? null;
  const configLink = configs?.find((c: any) => c.serviceType === "sitewatcher" && c.enabled)?.url;
  const link = data?.link ?? configLink;
  const unknown = availability === null || !sampleCount;

  return (
    <section data-testid="section-sitewatcher">
      <div className="flex items-center gap-2 mb-4">
        <Globe className="w-4 h-4 text-primary" />
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          SiteWatcher
        </h2>
        {!isLoading && !isError && !unknown && (
          <Badge variant="secondary" className="text-xs gap-1 ml-auto" data-testid="badge-availability">
            {availability.toFixed(1)}%
          </Badge>
        )}
      </div>

      {isLoading ? (
        <Card className="border-card-border">
          <CardContent className="p-4">
            <Skeleton className="h-4 w-32" />
          </CardContent>
        </Card>
      ) : isError || unknown ? (
        <Card className="border-card-border">
          <CardContent className="p-6 text-center text-sm text-muted-foreground">
            <CircleHelp className="w-5 h-5 mx-auto mb-2 text-muted-foreground" />
            Unknown — no samples in the last 24h, or SiteWatcher is unreachable.
            {link && (
              <div className="mt-3">
                <a href={link} target="_blank" rel="noreferrer" className="text-xs underline inline-flex items-center gap-1">
                  <ExternalLink className="w-3 h-3" /> Open the full monitoring page
                </a>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card className="border-card-border" data-testid="card-sitewatcher-summary">
          <CardContent className="p-4 flex items-center justify-between gap-4">
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-wider">Daily availability</div>
              <div className="text-3xl font-semibold tabular-nums mt-1" data-testid="text-availability">
                {availability.toFixed(1)}%
              </div>
              <div className="text-xs text-muted-foreground mt-1" data-testid="text-sample-count">
                {sampleCount ?? 0} samples in the last 24h
              </div>
            </div>
            {link && (
              <a href={link} target="_blank" rel="noreferrer" data-testid="link-sitewatcher-page"
                className="text-xs underline inline-flex items-center gap-1 shrink-0">
                <ExternalLink className="w-3 h-3" /> Full monitoring page
              </a>
            )}
          </CardContent>
        </Card>
      )}
    </section>
  );
}
