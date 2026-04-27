import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useTranslation } from "react-i18next"
import { Link, useLocation } from "react-router-dom"

export const IdxTab = ({ className }: { className?: string }) => {
    const { t } = useTranslation()
    const location = useLocation()

    return (
        <Tabs defaultValue={location.pathname} className={className}>
            {/* Fixed frame like other tabs; inner list scrolls horizontally on mobile */}
            <div className="relative inline-flex max-w-full overflow-hidden rounded-xl bg-muted/40 p-1 backdrop-blur supports-[backdrop-filter]:bg-muted/30">
                {/* On tablet/desktop, show ~3 tabs per view and allow horizontal scroll */}
                <TabsList className="w-full max-w-full min-w-0 justify-start gap-1 bg-transparent p-0 overflow-x-auto overflow-y-hidden overscroll-x-contain whitespace-nowrap [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <TabsTrigger className="shrink-0 rounded-lg" value="/dashboard/idx/templates" asChild>
                        <Link to="/dashboard/idx/templates">{t("Templates")}</Link>
                    </TabsTrigger>
                    <TabsTrigger className="shrink-0 rounded-lg" value="/dashboard/idx/configs" asChild>
                        <Link to="/dashboard/idx/configs">{t("Configs")}</Link>
                    </TabsTrigger>
                    <TabsTrigger className="shrink-0 rounded-lg" value="/dashboard/idx/node-group" asChild>
                        <Link to="/dashboard/idx/node-group">{t("NodeGroup")}</Link>
                    </TabsTrigger>
                    <TabsTrigger className="shrink-0 rounded-lg" value="/dashboard/idx/meta-data" asChild>
                        <Link to="/dashboard/idx/meta-data">{t("MetaData")}</Link>
                    </TabsTrigger>
                    <TabsTrigger className="shrink-0 rounded-lg" value="/dashboard/idx/meta-logs" asChild>
                        <Link to="/dashboard/idx/meta-logs">{t("MetaLogs")}</Link>
                    </TabsTrigger>
                    <TabsTrigger className="shrink-0 rounded-lg" value="/dashboard/idx/oauth2-gg" asChild>
                        <Link to="/dashboard/idx/oauth2-gg">{t("OAuth2GG")}</Link>
                    </TabsTrigger>
                </TabsList>
                {/* subtle edge fades to hint scroll */}
                <div className="pointer-events-none absolute inset-y-0 left-0 w-4 bg-gradient-to-r from-muted/40 to-transparent sm:hidden" />
                <div className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-muted/40 to-transparent sm:hidden" />
            </div>
        </Tabs>
    )
}

