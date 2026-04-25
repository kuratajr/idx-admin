import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useTranslation } from "react-i18next"
import { Link, useLocation } from "react-router-dom"

export const IdxTab = ({ className }: { className?: string }) => {
    const { t } = useTranslation()
    const location = useLocation()

    return (
        <Tabs defaultValue={location.pathname} className={className}>
            <TabsList className="grid w-full grid-cols-5">
                <TabsTrigger value="/dashboard/idx/templates" asChild>
                    <Link to="/dashboard/idx/templates">{t("Templates")}</Link>
                </TabsTrigger>
                <TabsTrigger value="/dashboard/idx/configs" asChild>
                    <Link to="/dashboard/idx/configs">{t("Configs")}</Link>
                </TabsTrigger>
                <TabsTrigger value="/dashboard/idx/node-group" asChild>
                    <Link to="/dashboard/idx/node-group">{t("NodeGroup")}</Link>
                </TabsTrigger>
                <TabsTrigger value="/dashboard/idx/meta-data" asChild>
                    <Link to="/dashboard/idx/meta-data">{t("MetaData")}</Link>
                </TabsTrigger>
                <TabsTrigger value="/dashboard/idx/meta-logs" asChild>
                    <Link to="/dashboard/idx/meta-logs">{t("MetaLogs")}</Link>
                </TabsTrigger>
            </TabsList>
        </Tabs>
    )
}

