"use client"
import { avisar } from "@/lib/avisos"

import { useState, useEffect } from "react"
import { Sidebar } from "@/components/sidebar"
import { AuditoriaSeguridad } from "@/components/admin/auditoria-seguridad"
import { ErroresRecientes } from "@/components/admin/errores-recientes"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Shield,
  Database,
  Download,
  Upload,
  Trash2,
  RefreshCw,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  MoreHorizontal,
  Play,
  Calendar,
  HardDrive,
  Activity,
  Settings,
  FileJson,
  RotateCcw,
  Search,
  Loader2,
  Info,
} from "lucide-react"
import {
  getBackups,
  createManualBackup,
  restoreBackupAction,
  deleteBackup,
  exportBackup,
  getBackupConfig,
  saveBackupConfig,
  cleanupBackups,
  getBackupStats,
  verifyBackupIntegrity,
  restoreFromExternalFile,
  validateExternalBackup,
  type BackupInfo,
  type BackupConfig,
} from "@/app/actions/backup-actions"
import { confirmar } from "@/lib/confirmar"

export default function SeguridadPage() {
  const [backups, setBackups] = useState<BackupInfo[]>([])
  const [config, setConfig] = useState<BackupConfig>({
    enabled: true,
    frequency: "weekly",
    day_of_week: 0,
    time: "03:00",
    keep_count: 8
  })
  const [stats, setStats] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [creatingBackup, setCreatingBackup] = useState(false)
  const [restoringBackup, setRestoringBackup] = useState<string | null>(null)
  const [deletingBackup, setDeletingBackup] = useState<string | null>(null)
  const [verifyingBackup, setVerifyingBackup] = useState<string | null>(null)
  const [verificationResult, setVerificationResult] = useState<any>(null)
  const [showRestoreDialog, setShowRestoreDialog] = useState(false)
  const [backupToRestore, setBackupToRestore] = useState<string | null>(null)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [backupToDelete, setBackupToDelete] = useState<string | null>(null)
  const [savingConfig, setSavingConfig] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const [setupError, setSetupError] = useState<string | null>(null)
  
  // Estados para recuperación
  const [selectedBackupForRestore, setSelectedBackupForRestore] = useState<string>("")
  const [externalFile, setExternalFile] = useState<File | null>(null)
  const [externalFileContent, setExternalFileContent] = useState<string>("")
  const [externalFileValidation, setExternalFileValidation] = useState<any>(null)
  const [validatingFile, setValidatingFile] = useState(false)
  const [restoringFromFile, setRestoringFromFile] = useState(false)
  const [restoreSource, setRestoreSource] = useState<"saved" | "external">("saved")

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    setLoading(true)
    setSetupError(null)
    try {
      const [backupsResult, configResult, statsResult] = await Promise.all([
        getBackups(),
        getBackupConfig(),
        getBackupStats()
      ])

      if (backupsResult.success) {
        setBackups(backupsResult.data)
      } else if (backupsResult.error) {
        setSetupError(backupsResult.error)
      }
      if (configResult.success && configResult.data) {
        setConfig(configResult.data)
      }
      if (statsResult.success && statsResult.data) {
        setStats(statsResult.data)
      }
    } catch (error) {
      console.error("Error cargando datos:", error)
    } finally {
      setLoading(false)
    }
  }

  const handleCreateBackup = async () => {
    setCreatingBackup(true)
    try {
      const result = await createManualBackup("Backup manual desde panel de seguridad")
      if (result.success) {
        await loadData()
      } else {
        avisar("Error al crear backup: " + result.error)
      }
    } catch (error) {
      avisar("Error al crear backup")
    } finally {
      setCreatingBackup(false)
    }
  }

  const handleRestoreBackup = async () => {
    if (!backupToRestore) return
    
    setRestoringBackup(backupToRestore)
    setShowRestoreDialog(false)
    
    try {
      const result = await restoreBackupAction(backupToRestore)
      if (result.success) {
        avisar("Backup restaurado correctamente")
        await loadData()
      } else {
        avisar("Error al restaurar: " + result.error)
      }
    } catch (error) {
      avisar("Error al restaurar backup")
    } finally {
      setRestoringBackup(null)
      setBackupToRestore(null)
    }
  }

  const handleDeleteBackup = async () => {
    if (!backupToDelete) return
    
    setDeletingBackup(backupToDelete)
    setShowDeleteDialog(false)
    
    try {
      const result = await deleteBackup(backupToDelete)
      if (result.success) {
        await loadData()
      } else {
        avisar("Error al eliminar: " + result.error)
      }
    } catch (error) {
      avisar("Error al eliminar backup")
    } finally {
      setDeletingBackup(null)
      setBackupToDelete(null)
    }
  }

  const handleExportBackup = async (backupId: string) => {
    try {
      const result = await exportBackup(backupId)
      if (result.success && result.data) {
        // Crear y descargar archivo
        const blob = new Blob([result.data], { type: "application/json" })
        const url = URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = result.filename || "backup.json"
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
      } else {
        avisar("Error al exportar: " + result.error)
      }
    } catch (error) {
      avisar("Error al exportar backup")
    }
  }

  const handleVerifyBackup = async (backupId: string) => {
    setVerifyingBackup(backupId)
    try {
      const result = await verifyBackupIntegrity(backupId)
      if (result.success) {
        setVerificationResult({ backupId, ...result })
      }
    } catch (error) {
      console.error("Error verificando:", error)
    } finally {
      setVerifyingBackup(null)
    }
  }

  const handleSaveConfig = async () => {
    setSavingConfig(true)
    try {
      const result = await saveBackupConfig(config)
      if (result.success) {
        avisar("Configuración guardada correctamente")
        await loadData()
      } else {
        avisar("Error al guardar: " + result.error)
      }
    } catch (error) {
      avisar("Error al guardar configuración")
    } finally {
      setSavingConfig(false)
    }
  }

  const handleCleanup = async () => {
    if (!await confirmar(`¿Eliminar backups antiguos? Se mantendrán los últimos ${config.keep_count}.`)) return
    
    try {
      const result = await cleanupBackups(config.keep_count)
      if (result.success) {
        avisar(`Se eliminaron ${result.deleted} backups antiguos`)
        await loadData()
      } else {
        avisar("Error: " + result.error)
      }
    } catch (error) {
      avisar("Error al limpiar backups")
    }
  }

  const handleExternalFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) {
      setExternalFile(null)
      setExternalFileContent("")
      setExternalFileValidation(null)
      return
    }

    setExternalFile(file)
    setValidatingFile(true)
    setExternalFileValidation(null)

    try {
      const content = await file.text()
      setExternalFileContent(content)
      
      // Validar el archivo
      const validation = await validateExternalBackup(content)
      setExternalFileValidation(validation)
    } catch (error) {
      setExternalFileValidation({ success: false, error: "Error al leer el archivo" })
    } finally {
      setValidatingFile(false)
    }
  }

  const handleRestoreFromSaved = async () => {
    if (!selectedBackupForRestore) {
      avisar("Selecciona un backup para restaurar")
      return
    }
    
    if (!await confirmar("¿Estás seguro? Se sobrescribirán los datos actuales. Se creará un backup de seguridad automático.")) {
      return
    }
    
    setRestoringBackup(selectedBackupForRestore)
    
    try {
      const result = await restoreBackupAction(selectedBackupForRestore)
      if (result.success) {
        avisar("Backup restaurado correctamente")
        await loadData()
        setSelectedBackupForRestore("")
      } else {
        avisar("Error al restaurar: " + result.error)
      }
    } catch (error) {
      avisar("Error al restaurar backup")
    } finally {
      setRestoringBackup(null)
    }
  }

  const handleRestoreFromExternal = async () => {
    if (!externalFileContent || !externalFileValidation?.valid) {
      avisar("Selecciona un archivo válido primero")
      return
    }
    
    if (!await confirmar("¿Estás seguro? Se sobrescribirán los datos actuales. Se creará un backup de seguridad automático.")) {
      return
    }
    
    setRestoringFromFile(true)
    
    try {
      const result = await restoreFromExternalFile(
        externalFileContent, 
        `Restaurado desde archivo: ${externalFile?.name || "archivo externo"}`
      )
      
      if (result.success) {
        avisar(`Backup restaurado correctamente.\nTablas: ${result.restored?.tablesCount}\nRegistros: ${result.restored?.totalRows}${result.error ? `\n\nAdvertencia: ${result.error}` : ""}`)
        await loadData()
        setExternalFile(null)
        setExternalFileContent("")
        setExternalFileValidation(null)
      } else {
        avisar("Error al restaurar: " + result.error)
      }
    } catch (error) {
      avisar("Error al restaurar desde archivo externo")
    } finally {
      setRestoringFromFile(false)
    }
  }

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString("es-ES", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    })
  }

  const filteredBackups = backups.filter(b => 
    b.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
    b.notes?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <main className="flex-1 overflow-auto">
        <div className="p-6 space-y-6">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold flex items-center gap-3">
                <Shield className="h-8 w-8 text-primary" />
                Centro de Seguridad
              </h1>
              <p className="text-muted-foreground mt-1">
                Gestión de copias de seguridad y restauración del sistema
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={loadData} disabled={loading}>
                <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
                Actualizar
              </Button>
              <Button onClick={handleCreateBackup} disabled={creatingBackup || !!setupError}>
                {creatingBackup ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Database className="h-4 w-4 mr-2" />
                )}
                Crear Backup Ahora
              </Button>
            </div>
          </div>

          {/* Alerta de error de configuración */}
          {setupError && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Configuración Requerida</AlertTitle>
              <AlertDescription>
                <p className="mb-2">{setupError}</p>
                <p className="text-sm">
                  Ve a Supabase → SQL Editor y ejecuta el contenido del archivo <code className="bg-red-100 px-1 rounded">scripts/45-backup-security-tables.sql</code>
                </p>
              </AlertDescription>
            </Alert>
          )}

          {/* Estadísticas */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Total Backups</p>
                    <p className="text-2xl font-bold">{stats?.totalBackups || 0}</p>
                  </div>
                  <Database className="h-8 w-8 text-muted-foreground" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Último Backup</p>
                    <p className="text-lg font-semibold">
                      {stats?.lastBackup ? formatDate(stats.lastBackup) : "Nunca"}
                    </p>
                  </div>
                  <Clock className="h-8 w-8 text-muted-foreground" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Este Mes</p>
                    <p className="text-2xl font-bold">{stats?.backupsThisMonth || 0}</p>
                  </div>
                  <Calendar className="h-8 w-8 text-muted-foreground" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Tamaño Total Est.</p>
                    <p className="text-2xl font-bold">{stats?.totalSizeEstimate || "0 B"}</p>
                  </div>
                  <HardDrive className="h-8 w-8 text-muted-foreground" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Próximo backup programado */}
          {config.enabled && stats?.nextScheduledBackup && (
            <Alert>
              <Clock className="h-4 w-4" />
              <AlertTitle>Próximo Backup Programado</AlertTitle>
              <AlertDescription>
                {formatDate(stats.nextScheduledBackup)} - 
                Frecuencia: {config.frequency === "daily" ? "Diaria" : config.frequency === "weekly" ? "Semanal" : "Mensual"}
              </AlertDescription>
            </Alert>
          )}

          {/* Tabs principales */}
          <AuditoriaSeguridad />

          {/* Errores del servidor guardados en errores_app */}
          <ErroresRecientes />

          <Tabs defaultValue="backups" className="space-y-4">
            <TabsList>
              <TabsTrigger value="backups" className="gap-2">
                <Database className="h-4 w-4" />
                Copias de Seguridad
              </TabsTrigger>
              <TabsTrigger value="restore" className="gap-2">
                <RotateCcw className="h-4 w-4" />
                Recuperación
              </TabsTrigger>
              <TabsTrigger value="schedule" className="gap-2">
                <Calendar className="h-4 w-4" />
                Programación
              </TabsTrigger>
              <TabsTrigger value="settings" className="gap-2">
                <Settings className="h-4 w-4" />
                Configuración
              </TabsTrigger>
            </TabsList>

            {/* Tab: Lista de Backups */}
            <TabsContent value="backups" className="space-y-4">
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle>Copias de Seguridad</CardTitle>
                      <CardDescription>
                        Historial de backups realizados. Los backups se guardan en la base de datos.
                      </CardDescription>
                    </div>
                    <div className="flex gap-2">
                      <div className="relative">
                        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                        <Input
                          placeholder="Buscar backup..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="pl-8 w-64"
                        />
                      </div>
                      <Button variant="outline" onClick={handleCleanup}>
                        <Trash2 className="h-4 w-4 mr-2" />
                        Limpiar Antiguos
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  {loading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                    </div>
                  ) : filteredBackups.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <Database className="h-12 w-12 mx-auto mb-4 opacity-50" />
                      <p>No hay copias de seguridad</p>
                      <Button className="mt-4" onClick={handleCreateBackup}>
                        Crear Primera Copia
                      </Button>
                    </div>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>ID / Fecha</TableHead>
                          <TableHead>Tipo</TableHead>
                          <TableHead>Tablas</TableHead>
                          <TableHead>Registros</TableHead>
                          <TableHead>Tamaño Est.</TableHead>
                          <TableHead>Estado</TableHead>
                          <TableHead className="text-right">Acciones</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredBackups.map((backup) => (
                          <TableRow key={backup.id}>
                            <TableCell>
                              <div>
                                <p className="font-mono text-xs text-muted-foreground">{backup.id}</p>
                                <p className="font-medium">{formatDate(backup.created_at)}</p>
                                {backup.notes && (
                                  <p className="text-xs text-muted-foreground">{backup.notes}</p>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge variant={backup.type === "manual" ? "default" : "secondary"}>
                                {backup.type === "manual" ? "Manual" : backup.type === "automatic" ? "Automático" : "Programado"}
                              </Badge>
                            </TableCell>
                            <TableCell>{backup.tables_count}</TableCell>
                            <TableCell>{backup.total_rows?.toLocaleString()}</TableCell>
                            <TableCell>{backup.size_estimate}</TableCell>
                            <TableCell>
                              {backup.status === "completed" ? (
                                <Badge variant="outline" className="text-green-600 border-green-600">
                                  <CheckCircle2 className="h-3 w-3 mr-1" />
                                  Completado
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-red-600 border-red-600">
                                  <XCircle className="h-3 w-3 mr-1" />
                                  Error
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon">
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem 
                                    onClick={() => handleVerifyBackup(backup.id)}
                                    disabled={verifyingBackup === backup.id}
                                  >
                                    <Activity className="h-4 w-4 mr-2" />
                                    Verificar Integridad
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => handleExportBackup(backup.id)}>
                                    <Download className="h-4 w-4 mr-2" />
                                    Descargar JSON
                                  </DropdownMenuItem>
                                  <DropdownMenuItem 
                                    onClick={() => {
                                      setBackupToRestore(backup.id)
                                      setShowRestoreDialog(true)
                                    }}
                                    disabled={restoringBackup === backup.id}
                                  >
                                    <RotateCcw className="h-4 w-4 mr-2" />
                                    Restaurar
                                  </DropdownMenuItem>
                                  <DropdownMenuItem 
                                    onClick={() => {
                                      setBackupToDelete(backup.id)
                                      setShowDeleteDialog(true)
                                    }}
                                    className="text-red-600"
                                    disabled={deletingBackup === backup.id}
                                  >
                                    <Trash2 className="h-4 w-4 mr-2" />
                                    Eliminar
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>

              {/* Resultado de verificación */}
              {verificationResult && (
                <Alert variant={verificationResult.valid ? "default" : "destructive"}>
                  {verificationResult.valid ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <AlertTriangle className="h-4 w-4" />
                  )}
                  <AlertTitle>
                    Verificación de {verificationResult.backupId}
                  </AlertTitle>
                  <AlertDescription>
                    <div className="mt-2 space-y-1">
                      <p>Tablas: {verificationResult.details?.tablesCount}</p>
                      <p>Registros totales: {verificationResult.details?.totalRows?.toLocaleString()}</p>
                      {verificationResult.details?.missingTables?.length > 0 && (
                        <p className="text-red-600">
                          Tablas faltantes: {verificationResult.details.missingTables.join(", ")}
                        </p>
                      )}
                    </div>
                  </AlertDescription>
                </Alert>
              )}
            </TabsContent>

            {/* Tab: Recuperación */}
            <TabsContent value="restore" className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Opción 1: Desde backups guardados */}
                <Card className={`cursor-pointer transition-all ${restoreSource === "saved" ? "ring-2 ring-primary" : ""}`}>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-primary/10 rounded-lg">
                          <Database className="h-6 w-6 text-primary" />
                        </div>
                        <div>
                          <CardTitle className="text-lg">Desde Backups Guardados</CardTitle>
                          <CardDescription>
                            Restaurar desde una copia guardada en el sistema
                          </CardDescription>
                        </div>
                      </div>
                      <input
                        type="radio"
                        name="restoreSource"
                        checked={restoreSource === "saved"}
                        onChange={() => setRestoreSource("saved")}
                        className="h-4 w-4"
                      />
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label>Seleccionar Backup</Label>
                      <Select
                        value={selectedBackupForRestore}
                        onValueChange={setSelectedBackupForRestore}
                        disabled={restoreSource !== "saved"}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Elegir backup..." />
                        </SelectTrigger>
                        <SelectContent>
                          {backups.filter(b => b.status === "completed").map((backup) => (
                            <SelectItem key={backup.id} value={backup.id}>
                              <div className="flex flex-col">
                                <span>{formatDate(backup.created_at)}</span>
                                <span className="text-xs text-muted-foreground">
                                  {backup.tables_count} tablas · {backup.total_rows?.toLocaleString()} registros
                                  {backup.notes && ` · ${backup.notes}`}
                                </span>
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {selectedBackupForRestore && restoreSource === "saved" && (
                      <Alert>
                        <Info className="h-4 w-4" />
                        <AlertDescription>
                          Se creará un backup de seguridad automático antes de restaurar.
                        </AlertDescription>
                      </Alert>
                    )}

                    <Button 
                      className="w-full"
                      onClick={handleRestoreFromSaved}
                      disabled={restoreSource !== "saved" || !selectedBackupForRestore || restoringBackup !== null}
                    >
                      {restoringBackup ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Restaurando...
                        </>
                      ) : (
                        <>
                          <RotateCcw className="h-4 w-4 mr-2" />
                          Restaurar Backup Seleccionado
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>

                {/* Opción 2: Desde archivo externo */}
                <Card className={`cursor-pointer transition-all ${restoreSource === "external" ? "ring-2 ring-primary" : ""}`}>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-orange-500/10 rounded-lg">
                          <Upload className="h-6 w-6 text-orange-500" />
                        </div>
                        <div>
                          <CardTitle className="text-lg">Desde Archivo Externo</CardTitle>
                          <CardDescription>
                            Importar desde USB, disco duro u otra ubicación
                          </CardDescription>
                        </div>
                      </div>
                      <input
                        type="radio"
                        name="restoreSource"
                        checked={restoreSource === "external"}
                        onChange={() => setRestoreSource("external")}
                        className="h-4 w-4"
                      />
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label>Archivo de Backup (.json)</Label>
                      <div className="flex gap-2">
                        <Input
                          type="file"
                          accept=".json,application/json"
                          onChange={handleExternalFileChange}
                          disabled={restoreSource !== "external"}
                          className="cursor-pointer"
                        />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Selecciona un archivo JSON exportado previamente
                      </p>
                    </div>

                    {validatingFile && (
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Validando archivo...
                      </div>
                    )}

                    {externalFileValidation && !validatingFile && (
                      <Alert variant={externalFileValidation.valid ? "default" : "destructive"}>
                        {externalFileValidation.valid ? (
                          <CheckCircle2 className="h-4 w-4" />
                        ) : (
                          <XCircle className="h-4 w-4" />
                        )}
                        <AlertTitle>
                          {externalFileValidation.valid ? "Archivo válido" : "Archivo inválido"}
                        </AlertTitle>
                        <AlertDescription>
                          {externalFileValidation.error ? (
                            <p>{externalFileValidation.error}</p>
                          ) : externalFileValidation.details && (
                            <div className="mt-2 space-y-1 text-sm">
                              <p><strong>Tablas:</strong> {externalFileValidation.details.tablesCount}</p>
                              <p><strong>Registros:</strong> {externalFileValidation.details.totalRows?.toLocaleString()}</p>
                              {externalFileValidation.details.createdAt && (
                                <p><strong>Fecha backup:</strong> {formatDate(externalFileValidation.details.createdAt)}</p>
                              )}
                              <details className="mt-2">
                                <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                                  Ver tablas incluidas
                                </summary>
                                <ul className="mt-1 ml-4 list-disc text-xs">
                                  {externalFileValidation.details.tables?.map((t: any) => (
                                    <li key={t.name}>{t.name}: {t.rows} registros</li>
                                  ))}
                                </ul>
                              </details>
                            </div>
                          )}
                        </AlertDescription>
                      </Alert>
                    )}

                    {externalFileValidation?.valid && restoreSource === "external" && (
                      <Alert>
                        <Info className="h-4 w-4" />
                        <AlertDescription>
                          Se creará un backup de seguridad automático antes de restaurar.
                        </AlertDescription>
                      </Alert>
                    )}

                    <Button 
                      className="w-full"
                      onClick={handleRestoreFromExternal}
                      disabled={restoreSource !== "external" || !externalFileValidation?.valid || restoringFromFile}
                    >
                      {restoringFromFile ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Restaurando...
                        </>
                      ) : (
                        <>
                          <Upload className="h-4 w-4 mr-2" />
                          Importar y Restaurar
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>
              </div>

              {/* Advertencia importante */}
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>¡Importante!</AlertTitle>
                <AlertDescription>
                  La restauración de un backup <strong>sobrescribirá todos los datos actuales</strong>. 
                  Se creará automáticamente un backup de seguridad antes de la restauración, 
                  pero asegúrate de que realmente quieres volver a este punto en el tiempo.
                </AlertDescription>
              </Alert>

              {/* Consejos */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Info className="h-4 w-4" />
                    Consejos para la Recuperación
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2 text-sm text-muted-foreground">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 mt-0.5 text-green-500 shrink-0" />
                      <span>Verifica la fecha e integridad del backup antes de restaurar</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 mt-0.5 text-green-500 shrink-0" />
                      <span>El sistema creará un backup automático de los datos actuales</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 mt-0.5 text-green-500 shrink-0" />
                      <span>Para archivos externos, usa backups exportados desde este sistema</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 mt-0.5 text-green-500 shrink-0" />
                      <span>Si necesitas restaurar datos de un USB, primero copia el archivo a tu ordenador</span>
                    </li>
                  </ul>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tab: Programación */}
            <TabsContent value="schedule" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Programación de Backups</CardTitle>
                  <CardDescription>
                    Configura la frecuencia y horario de las copias de seguridad automáticas
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="flex items-center justify-between p-4 border rounded-lg">
                    <div className="space-y-0.5">
                      <Label className="text-base">Backups Automáticos</Label>
                      <p className="text-sm text-muted-foreground">
                        Activar copias de seguridad automáticas programadas
                      </p>
                    </div>
                    <Switch
                      checked={config.enabled}
                      onCheckedChange={(checked) => setConfig({ ...config, enabled: checked })}
                    />
                  </div>

                  {config.enabled && (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                          <Label>Frecuencia</Label>
                          <Select
                            value={config.frequency}
                            onValueChange={(value: "daily" | "weekly" | "monthly") => 
                              setConfig({ ...config, frequency: value })
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="daily">Diaria</SelectItem>
                              <SelectItem value="weekly">Semanal</SelectItem>
                              <SelectItem value="monthly">Mensual</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        {config.frequency === "weekly" && (
                          <div className="space-y-2">
                            <Label>Día de la Semana</Label>
                            <Select
                              value={String(config.day_of_week || 0)}
                              onValueChange={(value) => 
                                setConfig({ ...config, day_of_week: parseInt(value) })
                              }
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="0">Domingo</SelectItem>
                                <SelectItem value="1">Lunes</SelectItem>
                                <SelectItem value="2">Martes</SelectItem>
                                <SelectItem value="3">Miércoles</SelectItem>
                                <SelectItem value="4">Jueves</SelectItem>
                                <SelectItem value="5">Viernes</SelectItem>
                                <SelectItem value="6">Sábado</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        )}

                        {config.frequency === "monthly" && (
                          <div className="space-y-2">
                            <Label>Día del Mes</Label>
                            <Select
                              value={String(config.day_of_month || 1)}
                              onValueChange={(value) => 
                                setConfig({ ...config, day_of_month: parseInt(value) })
                              }
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {Array.from({ length: 28 }, (_, i) => (
                                  <SelectItem key={i + 1} value={String(i + 1)}>
                                    Día {i + 1}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}

                        <div className="space-y-2">
                          <Label>Hora</Label>
                          <Input
                            type="time"
                            value={config.time}
                            onChange={(e) => setConfig({ ...config, time: e.target.value })}
                          />
                          <p className="text-xs text-muted-foreground">
                            Se recomienda programar fuera del horario laboral
                          </p>
                        </div>
                      </div>

                      <Alert>
                        <Info className="h-4 w-4" />
                        <AlertTitle>Información</AlertTitle>
                        <AlertDescription>
                          Los backups automáticos se ejecutan mediante Vercel Cron Jobs. 
                          Asegúrate de tener configurado el cron job en vercel.json.
                        </AlertDescription>
                      </Alert>
                    </>
                  )}

                  <div className="flex justify-end">
                    <Button onClick={handleSaveConfig} disabled={savingConfig}>
                      {savingConfig ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 mr-2" />
                      )}
                      Guardar Programación
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tab: Configuración */}
            <TabsContent value="settings" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Configuración General</CardTitle>
                  <CardDescription>
                    Ajustes de retención y notificaciones
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-2">
                    <Label>Backups a Mantener</Label>
                    <Select
                      value={String(config.keep_count)}
                      onValueChange={(value) => 
                        setConfig({ ...config, keep_count: parseInt(value) })
                      }
                    >
                      <SelectTrigger className="w-48">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="4">Últimos 4</SelectItem>
                        <SelectItem value="8">Últimos 8</SelectItem>
                        <SelectItem value="12">Últimos 12</SelectItem>
                        <SelectItem value="24">Últimos 24</SelectItem>
                        <SelectItem value="52">Últimos 52</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-sm text-muted-foreground">
                      Los backups más antiguos se eliminarán automáticamente
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label>Email de Notificaciones (opcional)</Label>
                    <Input
                      type="email"
                      placeholder="admin@empresa.com"
                      value={config.notify_email || ""}
                      onChange={(e) => setConfig({ ...config, notify_email: e.target.value })}
                      className="w-80"
                    />
                    <p className="text-sm text-muted-foreground">
                      Recibirás notificaciones cuando se complete o falle un backup
                    </p>
                  </div>

                  <div className="flex justify-end">
                    <Button onClick={handleSaveConfig} disabled={savingConfig}>
                      {savingConfig ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 mr-2" />
                      )}
                      Guardar Configuración
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Información del Sistema</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div className="flex justify-between py-2 border-b">
                      <span className="text-muted-foreground">Almacenamiento</span>
                      <span>Base de datos Supabase (tabla system_backups)</span>
                    </div>
                    <div className="flex justify-between py-2 border-b">
                      <span className="text-muted-foreground">Formato</span>
                      <span>JSON comprimido</span>
                    </div>
                    <div className="flex justify-between py-2 border-b">
                      <span className="text-muted-foreground">Tablas incluidas</span>
                      <span>Clientes, Artículos, Reservas, Pedidos, Albaranes, Facturas, etc.</span>
                    </div>
                    <div className="flex justify-between py-2">
                      <span className="text-muted-foreground">Backup más antiguo</span>
                      <span>{stats?.oldestBackup ? formatDate(stats.oldestBackup) : "N/A"}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </main>

      {/* Diálogo de Restauración */}
      <Dialog open={showRestoreDialog} onOpenChange={setShowRestoreDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-600">
              <AlertTriangle className="h-5 w-5" />
              Confirmar Restauración
            </DialogTitle>
            <DialogDescription>
              Esta acción sobrescribirá los datos actuales con los del backup seleccionado.
              Se creará automáticamente un backup de seguridad antes de restaurar.
            </DialogDescription>
          </DialogHeader>
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>¡Atención!</AlertTitle>
            <AlertDescription>
              Esta operación no se puede deshacer fácilmente. Asegúrate de que quieres 
              restaurar los datos a este punto en el tiempo.
            </AlertDescription>
          </Alert>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowRestoreDialog(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleRestoreBackup}>
              <RotateCcw className="h-4 w-4 mr-2" />
              Sí, Restaurar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Diálogo de Eliminación */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar Backup</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de que quieres eliminar este backup? Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteDialog(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDeleteBackup}>
              <Trash2 className="h-4 w-4 mr-2" />
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
