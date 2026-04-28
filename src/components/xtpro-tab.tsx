import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useTranslation } from "react-i18next"
import { Link, useLocation } from "react-router-dom"

export const XtproTab = ({ className }: { className?: string }) => {
    const { t } = useTranslation()
    const location = useLocation()

    return (
        <Tabs defaultValue={location.pathname} className={className}>
            <div className="relative inline-flex max-w-full overflow-hidden rounded-xl bg-muted/40 p-1 backdrop-blur supports-[backdrop-filter]:bg-muted/30">
                <TabsList className="w-full max-w-full min-w-0 justify-start gap-1 bg-transparent p-0 overflow-x-auto overflow-y-hidden overscroll-x-contain whitespace-nowrap [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <TabsTrigger className="shrink-0 rounded-lg" value="/dashboard/xtpro/overview" asChild>
                        <Link to="/dashboard/xtpro/overview">{t("XtproOverview")}</Link>
                    </TabsTrigger>
                    <TabsTrigger className="shrink-0 rounded-lg" value="/dashboard/xtpro/tunnels" asChild>
                        <Link to="/dashboard/xtpro/tunnels">{t("XtproTunnels")}</Link>
                    </TabsTrigger>
                    <TabsTrigger className="shrink-0 rounded-lg" value="/dashboard/xtpro/users" asChild>
                        <Link to="/dashboard/xtpro/users">{t("XtproUsers")}</Link>
                    </TabsTrigger>
                </TabsList>
                <div className="pointer-events-none absolute inset-y-0 left-0 w-4 bg-gradient-to-r from-muted/40 to-transparent sm:hidden" />
                <div className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-muted/40 to-transparent sm:hidden" />
            </div>
        </Tabs>
    )
}
