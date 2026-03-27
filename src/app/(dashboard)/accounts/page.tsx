
"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Plus, Wallet, CreditCard, ArrowUpRight, MoreVertical, Loader2, Edit2, Landmark, Trash2, AlertCircle, RefreshCw, Hash } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { SummaryCardsContainer } from "@/components/dashboard/summary-cards"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu"
import { useFirestore, useCollection, useUser, useMemoFirebase } from "@/firebase"
import { collection, addDoc, query, orderBy, doc, updateDoc, deleteDoc, getDocs } from "firebase/firestore"
import { errorEmitter } from "@/firebase/error-emitter"
import { FirestorePermissionError } from "@/firebase/errors"
import Link from "next/link"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { useToast } from "@/hooks/use-toast"

const ACCOUNT_TYPES = ["Corrente", "Poupança", "Investimento", "Crédito"]

export default function AccountsPage() {
  const db = useFirestore()
  const { user } = useUser()
  const { toast } = useToast()
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [editingAccount, setEditingAccount] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)

  const accountsCollection = useMemoFirebase(() => {
    if (!db || !user) return null
    return collection(db, "users", user.uid, "accounts")
  }, [db, user])

  const accountsQuery = useMemoFirebase(() => {
    if (!accountsCollection) return null
    return query(accountsCollection, orderBy("name"))
  }, [accountsCollection])

  const { data: accounts, isLoading: loadingAccounts } = useCollection(accountsQuery)

  async function handleAddAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!db || !user || !accountsCollection) return

    setLoading(true)
    const formData = new FormData(event.currentTarget)
    const initialBalance = parseFloat(formData.get("balance") as string || "0")
    
    const newAccount = {
      name: formData.get("name") as string,
      bankName: formData.get("bank") as string,
      agency: formData.get("agency") as string || "",
      accountNumber: formData.get("accountNumber") as string || "",
      currentBalance: initialBalance,
      initialBalance: initialBalance,
      accountType: formData.get("type") as string,
      currency: "BRL",
      isActive: true,
      userId: user.uid,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }

    addDoc(accountsCollection, newAccount)
      .then(() => {
        setIsDialogOpen(false)
        toast({ title: "Sucesso", description: "Conta criada com sucesso." })
      })
      .catch(async (error) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: accountsCollection.path,
          operation: 'create',
          requestResourceData: newAccount,
        }))
      })
      .finally(() => {
        setLoading(false)
      })
  }

  async function handleUpdateAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!db || !user || !editingAccount) return

    setLoading(true)
    const formData = new FormData(event.currentTarget)
    const accountRef = doc(db, "users", user.uid, "accounts", editingAccount.id)
    
    const updatedData = {
      name: formData.get("name") as string,
      bankName: formData.get("bank") as string,
      agency: formData.get("agency") as string || "",
      accountNumber: formData.get("accountNumber") as string || "",
      accountType: formData.get("type") as string,
      initialBalance: parseFloat(formData.get("initialBalance") as string || "0"),
      currentBalance: parseFloat(formData.get("balance") as string || "0"),
      updatedAt: new Date().toISOString()
    }

    updateDoc(accountRef, updatedData)
      .then(() => {
        setIsEditDialogOpen(false)
        toast({ title: "Sucesso", description: "Conta atualizada." })
      })
      .catch(async (error) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: accountRef.path,
          operation: 'update',
          requestResourceData: updatedData,
        }))
      })
      .finally(() => {
        setLoading(false)
      })
  }

  async function handleDeleteAccount(id: string) {
    if (!db || !user) return
    const accountRef = doc(db, "users", user.uid, "accounts", id)
    if (!confirm("Tem certeza que deseja excluir esta conta? Todas as transações vinculadas permanecerão no histórico mas sem conta associada.")) return

    deleteDoc(accountRef).then(() => {
      toast({ title: "Sucesso", description: "Conta excluída." })
    }).catch(async (error) => {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: accountRef.path,
        operation: 'delete',
      }))
    })
  }

  async function handleSyncBalances() {
    if (!db || !user || !accounts) return
    setIsSyncing(true)
    
    try {
      const txsSnapshot = await getDocs(collection(db, "users", user.uid, "transactions"))
      const txs = txsSnapshot.docs.map(d => ({ id: d.id, ...d.data() } as any))

      for (const account of accounts) {
        const accountTxs = txs.filter(t => t.accountId === account.id && t.status === 'cleared')
        let newBalance = Number(account.initialBalance || 0)
        
        accountTxs.forEach(t => {
          if (t.type === 'income') newBalance += Number(t.amount)
          else newBalance -= Number(t.amount)
        })

        await updateDoc(doc(db, "users", user.uid, "accounts", account.id), {
          currentBalance: Number(newBalance.toFixed(2)),
          updatedAt: new Date().toISOString()
        })
      }
      
      toast({ title: "Sincronização Concluída", description: "Saldos recalculados com base nas transações." })
    } catch (error) {
      toast({ title: "Erro", description: "Não foi possível sincronizar.", variant: "destructive" })
    } finally {
      setIsSyncing(false)
    }
  }

  const totalBalance = accounts?.reduce((acc, curr: any) => acc + (Number(curr.currentBalance) || 0), 0) || 0

  if (!user) return null

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold tracking-tight font-headline">Contas e Bancos</h2>
            <p className="text-muted-foreground">Gerencie seus saldos e instituições.</p>
          </div>
          
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={handleSyncBalances} disabled={isSyncing} className="h-11 border-2">
              {isSyncing ? <Loader2 className="mr-2 size-4 animate-spin" /> : <RefreshCw className="mr-2 size-4" />}
              Sincronizar
            </Button>
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button className="h-11 shadow-lg bg-primary">
                  <Plus className="mr-2 size-5" /> Nova Conta
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[500px]">
                <form onSubmit={handleAddAccount}>
                  <DialogHeader>
                    <DialogTitle>Nova Conta</DialogTitle>
                    <DialogDescription>Insira os detalhes do banco ou carteira.</DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-4 py-4">
                    <div className="grid gap-2">
                      <Label htmlFor="name">Nome da Conta (Apelido)</Label>
                      <Input id="name" name="name" placeholder="Ex: Principal" required />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="bank">Instituição / Banco</Label>
                      <Input id="bank" name="bank" placeholder="Ex: Nubank, Itaú..." required />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="grid gap-2">
                        <Label htmlFor="agency">Agência</Label>
                        <Input id="agency" name="agency" placeholder="Ex: 0001" />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="accountNumber">Número da Conta</Label>
                        <Input id="accountNumber" name="accountNumber" placeholder="Ex: 12345-6" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="grid gap-2">
                        <Label htmlFor="balance">Saldo Atual (R$)</Label>
                        <Input id="balance" name="balance" type="number" step="0.01" placeholder="0,00" required />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="type">Tipo</Label>
                        <Select name="type" defaultValue="Corrente">
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {ACCOUNT_TYPES.map(type => (
                              <SelectItem key={type} value={type}>{type}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>Cancelar</Button>
                    <Button type="submit" disabled={loading}>
                      {loading && <Loader2 className="mr-2 size-4 animate-spin" />}
                      Salvar
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        <SummaryCardsContainer income={0} expense={0} balance={totalBalance} />
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {loadingAccounts ? (
          <div className="col-span-full flex justify-center py-12">
            <Loader2 className="size-8 animate-spin text-primary" />
          </div>
        ) : (
          <>
            {accounts?.map((acc: any) => (
              <Card key={acc.id} className="border-2 overflow-hidden hover:border-primary transition-all">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <div className="flex items-center gap-3">
                    <div className="bg-primary text-white p-2 rounded-lg">
                      {acc.accountType === 'Crédito' ? <CreditCard className="size-5" /> : <Wallet className="size-5" />}
                    </div>
                    <div>
                      <CardTitle className="text-lg">{acc.name}</CardTitle>
                      <CardDescription className="flex items-center gap-1">
                        <Landmark className="size-3" /> {acc.bankName}
                      </CardDescription>
                    </div>
                  </div>
                  
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="size-8"><MoreVertical className="size-4" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => {
                        setEditingAccount(acc)
                        setIsEditDialogOpen(true)
                      }}>
                        <Edit2 className="mr-2 size-4" /> Editar
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-rose-600" onClick={() => handleDeleteAccount(acc.id)}>
                        <Trash2 className="mr-2 size-4" /> Excluir
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </CardHeader>
                <CardContent className="pt-4 space-y-4">
                  <div className="flex justify-between items-end border-b pb-4">
                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] text-muted-foreground uppercase font-bold">Abertura</span>
                      <span className="text-sm font-medium text-muted-foreground">
                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(acc.initialBalance) || 0)}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1 text-right">
                      <span className="text-[10px] text-muted-foreground uppercase font-bold">Atual</span>
                      <span className={`text-xl font-bold ${(Number(acc.currentBalance) || 0) < 0 ? 'text-rose-600' : 'text-foreground'}`}>
                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(acc.currentBalance) || 0)}
                      </span>
                    </div>
                  </div>
                  {(acc.agency || acc.accountNumber) && (
                    <div className="flex items-center gap-4 text-xs text-muted-foreground pt-2">
                      {acc.agency && <span className="flex items-center gap-1"><Hash className="size-3" /> Ag: {acc.agency}</span>}
                      {acc.accountNumber && <span className="flex items-center gap-1"><Landmark className="size-3" /> Cta: {acc.accountNumber}</span>}
                    </div>
                  )}
                </CardContent>
                <CardFooter className="bg-muted/20 flex justify-between items-center py-3">
                  <Badge variant="outline" className="bg-background">{acc.accountType}</Badge>
                  <Button asChild variant="ghost" size="sm" className="text-primary">
                    <Link href={`/transactions?accountId=${acc.id}`}>
                      Extrato <ArrowUpRight className="ml-1 size-3" />
                    </Link>
                  </Button>
                </CardFooter>
              </Card>
            ))}
            
            <button 
              onClick={() => setIsDialogOpen(true)}
              className="h-full min-h-[180px] border-2 border-dashed rounded-lg flex flex-col items-center justify-center gap-2 hover:bg-primary/5 hover:border-primary transition-all w-full"
            >
              <Plus className="size-6 text-muted-foreground" />
              <span className="font-semibold text-muted-foreground text-sm">Nova conta</span>
            </button>
          </>
        )}
      </div>

      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          {editingAccount ? (
            <form onSubmit={handleUpdateAccount}>
              <DialogHeader>
                <DialogTitle>Editar Conta</DialogTitle>
                <DialogDescription>Atualize as informações da conta.</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <Alert variant="destructive" className="bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/50 text-amber-800 dark:text-amber-300">
                  <AlertCircle className="size-4" />
                  <AlertTitle>Atenção</AlertTitle>
                  <AlertDescription className="text-xs">O Saldo de Abertura é usado como base para sincronizações.</AlertDescription>
                </Alert>
                <div className="grid gap-2">
                  <Label>Nome (Apelido)</Label>
                  <Input name="name" defaultValue={editingAccount.name} required />
                </div>
                <div className="grid gap-2">
                  <Label>Instituição</Label>
                  <Input name="bank" defaultValue={editingAccount.bankName} required />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label>Agência</Label>
                    <Input name="agency" defaultValue={editingAccount.agency} />
                  </div>
                  <div className="grid gap-2">
                    <Label>Número da Conta</Label>
                    <Input name="accountNumber" defaultValue={editingAccount.accountNumber} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label>Saldo Abertura (R$)</Label>
                    <Input name="initialBalance" type="number" step="0.01" defaultValue={editingAccount.initialBalance} required />
                  </div>
                  <div className="grid gap-2">
                    <Label>Saldo Atual (R$)</Label>
                    <Input name="balance" type="number" step="0.01" defaultValue={editingAccount.currentBalance} required />
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label>Tipo</Label>
                  <Select name="type" defaultValue={editingAccount.accountType}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {ACCOUNT_TYPES.map(type => (
                        <SelectItem key={type} value={type}>{type}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>Cancelar</Button>
                <Button type="submit" disabled={loading}>
                  {loading && <Loader2 className="mr-2 size-4 animate-spin" />}
                  Salvar
                </Button>
              </DialogFooter>
            </form>
          ) : (
             <div className="h-40 flex items-center justify-center"><Loader2 className="size-8 animate-spin text-primary" /></div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
