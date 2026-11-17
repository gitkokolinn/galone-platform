import BetNotice from '../betNotice';
import type {BetReceipt} from '../betNotice';
import {MIN_BET,MAX_BET} from "../../utils/betLimits";
import SelectionNotice from "../selectionNotice";
import { animalLabel } from '../../i18n';
import { translate,useLanguage } from '../../i18n';
import { FaCoins } from "react-icons/fa"
import { useState, useEffect, useRef, useMemo } from "react"
import { useOutletContext, useNavigate } from "react-router-dom"
import { useGame } from "../../hooks/useGame"
import {useDialogFocus} from "../../hooks/useDialogFocus"

// Import translations

type Language = "ch" | "my"


const getLanguage = (): Language => {
  const saved = localStorage.getItem("language") as Language
  return saved === "ch" || saved === "my" ? saved : "my"
}


interface Animal {
  id: number
  name: string
  chineseName: string
  image: string
  selectedImage: string
}

interface BettingTabProps {
  toggleAnimal: (id: number) => void
  selectedAnimals: number[]
  betAmount: string
  setBetAmount: (amount: string) => void
  moneyAmounts: number[]
  balance: number
}

const ANIMALS: Animal[] = [
  { id: 1, name: "ကျား", chineseName: "虎", image: "tiger.png", selectedImage: "premiumTiger.png" },
  { id: 2, name: "ဆင်", chineseName: "象", image: "elephant.png", selectedImage: "premiumElephant.png" },
  { id: 3, name: "ငါး", chineseName: "鱼", image: "fish.png", selectedImage: "premiumFish.png" },
  { id: 4, name: "လိပ်", chineseName: "龟", image: "tortoise.png", selectedImage: "premiumTortoise.png" },
  { id: 5, name: "ကြက်", chineseName: "鸡", image: "chicken.png", selectedImage: "premiumChicken.png" },
  { id: 6, name: "ပုဇွန်", chineseName: "虾", image: "shrimp.png", selectedImage: "premiumShrimp.png" },
]





const DEFAULT_BET = "1000"
const REQUIRED_RECHARGE_AMOUNT = 5000
const WINNING_BALANCE_TRIGGER = 10000

const getTwoPairs = (animals: Animal[]): [Animal, Animal][] => {
  const pairs: [Animal, Animal][] = []
  for (let i = 0; i < animals.length; i++)
    for (let j = i + 1; j < animals.length; j++)
      pairs.push([animals[i], animals[j]])
  return pairs
}

// Animal name in the selected language (Myanmar name or Chinese name)
const getAnimalLabel = (animal: Animal): string =>
  getLanguage() === "my" ? animal.name : animal.chineseName

// Draw results come from the server as Myanmar names or "refund"
const translateResult = (result: string): string => animalLabel(result)

const BettingTab = ({
  toggleAnimal,
  selectedAnimals,
  betAmount,
  setBetAmount,
  moneyAmounts,
  balance,
}: BettingTabProps) => {
  const [language]=useLanguage()
  const t=(key:string)=>translate(key,language)
  const { game } = useOutletContext<{ game: ReturnType<typeof useGame> }>()
  const navigate = useNavigate();
  useEffect(()=> {

  }, [moneyAmounts])
  const {
    currentDrawing,
    user,
    canBet,
    statusIcon,
    drawingResults,
    placeOneNumberBet,
    placeTwoNumberBet,
    placeThreeNumberBet,
    refreshBalance,
    bettingSystemOpen,
    unreadNotificationCount,
    unclaimedBonusCount,
    privateNotifications,
  } = game

  const needsRechargeRestriction = useMemo(() => {
    const userBalance = user?.balance ?? balance
    const verifiedRechargeAmount = user?.verified_recharge_amount ?? 0
    return userBalance >= WINNING_BALANCE_TRIGGER && verifiedRechargeAmount < REQUIRED_RECHARGE_AMOUNT
  }, [user?.balance, user?.verified_recharge_amount, balance])

  const hasImportantNotification = privateNotifications?.some(
    (notif) => !notif.read && (notif.mode === "warning" || notif.mode === "promo")
  ) ?? false

  const latestImportantNotification = privateNotifications?.find(
    (notif) => !notif.read && (notif.mode === "warning" || notif.mode === "promo")
  )

  // Show the notification text in the selected language
  const importantMessage = latestImportantNotification
    ? (getLanguage() === "my" && latestImportantNotification.myanmar_message
        ? latestImportantNotification.myanmar_message
        : latestImportantNotification.message)
    : ""

  const effectiveCanBet = canBet && bettingSystemOpen && !needsRechargeRestriction

  const [toast, setToast] = useState<string | null>(null)
  const [globalToast, setGlobalToast] = useState<string | null>(null)
  const [receipt,setReceipt]=useState<BetReceipt|null>(null)
  const [globalToastType, setGlobalToastType] = useState<"success" | "error" | null>(null)
  const [showConfirm, setShowConfirm] = useState(false)
  const [isPlacing, setIsPlacing] = useState(false)
  const placing=useRef(false)
  const confirmRef=useDialogFocus(showConfirm,()=>{if(!placing.current)setShowConfirm(false)})
  const [showImportantAlert, setShowImportantAlert] = useState(hasImportantNotification)
  const [showRechargeRestrictionModal, setShowRechargeRestrictionModal] = useState(false)

  const inputRef = useRef<HTMLInputElement>(null)

  const selectedAnimalObjects = selectedAnimals
    .map((id) => ANIMALS.find((a) => a.id === id))
    .filter((a): a is Animal => a !== undefined)

  const selectedAnimalLabels = selectedAnimalObjects.map(a => getAnimalLabel(a))

  const amount = Number(betAmount)
  const isThreeBet = selectedAnimals.length === 3
  const totalAmount = isThreeBet ? amount * 3 : amount
  const twoPairs = isThreeBet ? getTwoPairs(selectedAnimalObjects) : []

  const amountError =
    betAmount && amount > 0
      ? amount < MIN_BET
        ? `${t("min_bet")} ${MIN_BET.toLocaleString()} ${translate("currency_short")}`
        : amount > MAX_BET
        ? `${t("max_bet")} ${MAX_BET.toLocaleString()} ${t("currency_short")}`
        : isThreeBet && totalAmount > (user?.balance || 0)
        ? `${t("total_bet_prefix")} ${totalAmount.toLocaleString()} ${translate("currency_short")} ${t("exceeds_balance")}`
        : !isThreeBet && amount > (user?.balance || 0)
        ? t("insufficient_balance")
        : null
      : null

  useEffect(() => {
    const hasImportant = privateNotifications?.some(
      (notif) => !notif.read && (notif.mode === "warning" || notif.mode === "promo")
    ) ?? false
    setShowImportantAlert(hasImportant)
  }, [privateNotifications])

  useEffect(() => {
    if (!toast) return
    const tTimeout = setTimeout(() => setToast(null), 2000)
    return () => clearTimeout(tTimeout)
  }, [toast])

  useEffect(() => {
    if (!globalToast) return
    const tTimeout = setTimeout(() => {
      setGlobalToast(null)
      setGlobalToastType(null)
      setReceipt(null)
    }, globalToastType==="success"?4500:5500)
    return () => clearTimeout(tTimeout)
  }, [globalToast,globalToastType])

  const prefetchedImages = useRef(new Set<string>())
  const prefetchSelectedImage = (image: string) => {
    if (!canBet || !bettingSystemOpen || needsRechargeRestriction || prefetchedImages.current.has(image)) return
    prefetchedImages.current.add(image)
    const img = new Image()
    img.fetchPriority = 'low'
    img.src = '/' + image
  }

  const dismissKeyboard = () => inputRef.current?.blur()

  const handleAnimalClick = (id: number) => {
    if (isPlacing) return
    if (!canBet || !bettingSystemOpen) {
      setToast(bettingSystemOpen ? t("betting_closed") : t("system_paused"))
      return
    }
    if (needsRechargeRestriction) {
      setShowRechargeRestrictionModal(true)
      return
    }
    const isSelected = selectedAnimals.includes(id)
    if (!isSelected && selectedAnimals.length >= 3) {
      setToast(t("max_animals_selected"))
      return
    }
    toggleAnimal(id)
  }

  useEffect(() => {
    if (!effectiveCanBet) return
    if (selectedAnimals.length === 1) setToast(t("single_bet"))
    if (selectedAnimals.length === 2) setToast(t("double_bet"))
    if (selectedAnimals.length === 3) setToast(t("triple_bet"))
  }, [selectedAnimals, effectiveCanBet, language])

  const handleOpenConfirm = () => {
    if (needsRechargeRestriction) {
      setShowRechargeRestrictionModal(true)
      return
    }
    if (!effectiveCanBet) {
      setGlobalToastType("error")
      setGlobalToast(bettingSystemOpen ? t("betting_closed") : t("system_paused"))
      return
    }
    setShowConfirm(true)
  }

  const handleConfirmBet = async () => {
    if(placing.current||isPlacing)return
    if (!effectiveCanBet) {
      setGlobalToastType("error")
      setGlobalToast(bettingSystemOpen ? t("betting_closed") : t("system_paused"))
      setShowConfirm(false)
      return
    }

    if (needsRechargeRestriction) {
      setShowRechargeRestrictionModal(true)
      setShowConfirm(false)
      return
    }

    if(amount>MAX_BET){setGlobalToastType("error");setGlobalToast(`${t("max_bet")} ${MAX_BET.toLocaleString()} ${t("currency_short")}`);setShowConfirm(false);return}
    if (!Number.isSafeInteger(amount)||!Number.isSafeInteger(totalAmount)||amount < MIN_BET||selectedAnimals.length<1||selectedAnimals.length>3) {
      setGlobalToastType("error")
      setGlobalToast(`${t("min_bet")} ${MIN_BET.toLocaleString()} ${translate("currency_short")}`)
      setShowConfirm(false)
      return
    }

    if (totalAmount > (user?.balance || 0)) {
      setGlobalToastType("error")
      setGlobalToast(t("insufficient_balance"))
      setShowConfirm(false)
      return
    }

    if (amount <= 0) {
      setGlobalToastType("error")
      setGlobalToast(t("invalid_amount"))
      setShowConfirm(false)
      return
    }

    placing.current=true
    setIsPlacing(true)

    try {
      const names=selectedAnimalObjects.map(a=>a.name)
      const roundId=currentDrawing?.id
      if(!roundId)throw new Error(t('betting_closed'))
      if(names.length===1)await placeOneNumberBet(names[0],amount)
      else if(names.length===2)await placeTwoNumberBet(names[0],names[1],amount)
      else if(names.length===3)await placeThreeNumberBet(names[0],names[1],names[2],amount)
      setGlobalToastType("success")
      setGlobalToast(t("bet_success"))
      setReceipt({round:roundId,amount:totalAmount,animals:selectedAnimalObjects.map(a=>({name:a.name,image:a.image}))})
      setToast(null)
      selectedAnimals.forEach((id) => toggleAnimal(id))
      setBetAmount(DEFAULT_BET)
      void refreshBalance()
    } catch (error) {
      const msg = error instanceof Error ? error.message : ""
      const isNetwork =
        msg.includes("Network") ||
        msg.includes("fetch") ||
        msg.includes("500") ||
        msg.includes("502") ||
        msg.includes("503") ||
        msg.includes("timeout") ||
        msg.includes("ECONNREFUSED") ||
        msg.match(/^\d{3}$/) !== null
      setGlobalToastType("error")
      setGlobalToast(isNetwork ? t("network_error_retry") : msg || t("bet_failed"))
    } finally {
      placing.current=false
      setIsPlacing(false)
      setShowConfirm(false)
    }
  }

  const isBetDisabled =
    !effectiveCanBet ||
    selectedAnimals.length === 0 ||
    !betAmount ||
    !Number.isSafeInteger(amount) ||
    !Number.isSafeInteger(totalAmount) ||
    amount < MIN_BET ||
    amount > MAX_BET ||
    totalAmount > (user?.balance || 0) ||
    isPlacing ||
    needsRechargeRestriction

  const getBetButtonLabel = () => {
    if (needsRechargeRestriction) {
      return (
        <>
          <span>⚠️</span>
          <span>{t("need_recharge")}</span>
        </>
      )
    }
    if (!bettingSystemOpen) {
      return (
        <>
          <span>🔒</span>
          <span>{t("system_paused")}</span>
        </>
      )
    }
    if (!canBet) {
      return (
        <>
          <span>{statusIcon}</span>
          <span>
            {currentDrawing?.betting_state?.type === "closed_for_today"
              ? t("closed_for_today")
              : currentDrawing?.betting_state?.type === "results_announced"
              ? t("results_announced")
              : t("betting_closed")}
          </span>
        </>
      )
    }
    if (isPlacing) {
      return (
        <>
          <span>⏳</span>
          <span>{t("betting")}</span>
        </>
      )
    }
    if (isThreeBet && amount >= MIN_BET) {
      return (
        <>
          <span>{t("bet")} •</span>
          <span className="font-mono">{totalAmount.toLocaleString()} {translate("currency_short")} ({t("three_combinations")})</span>
        </>
      )
    }
    return (
      <>
        <span>{t("bet")} •</span>
        <span className="font-mono">{Number(betAmount || 0).toLocaleString()} {translate("currency_short")}</span>
      </>
    )
  }

  return (
    <div className="flex flex-col h-full relative">
      
      {toast&&<SelectionNotice message={toast} choices={[t('single_bet'),t('double_bet'),t('triple_bet')].includes(toast)?selectedAnimalObjects.map(a=>({name:getAnimalLabel(a),image:a.image})):[]}/>} 

      {globalToast&&<BetNotice message={globalToast} success={globalToastType==='success'} receipt={receipt} onClose={()=>{setGlobalToast(null);setReceipt(null)}}/>}

      {/* Recharge Restriction Modal */}
      {showRechargeRestrictionModal && (
        <div className="fixed inset-0 z-[99999999] bg-black/75 flex items-center justify-center px-4">
          <div className="bg-[var(--bg-primary)] border-2 border-red-500 rounded-xl p-5 w-full max-w-sm">
            <div className="text-center mb-4">
              <div className="w-16 h-16 mx-auto mb-3 bg-red-500/20 rounded-full flex items-center justify-center">
                <span className="text-3xl">⚠️</span>
              </div>
              <h3 className="text-base font-black text-red-400 mb-2">{t("need_recharge_title")}</h3>
              <p className="text-sm text-white/70 leading-relaxed">
                {t("need_recharge_message")}
              </p>
              <p className="text-xs text-white/40 mt-2">
                {t("current_verified_amount")}: {(user?.verified_recharge_amount ?? 0).toLocaleString()} {translate("currency_short")}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setShowRechargeRestrictionModal(false)
                  navigate("/recharge")
                }}
                className="flex-1 py-2.5 rounded bg-gradient-to-b from-[var(--gold)] to-[var(--gold-dim)] text-[var(--casino-dark-red)] font-black text-xs"
              >
                {t("recharge_now")}
              </button>
              <button
                onClick={() => setShowRechargeRestrictionModal(false)}
                className="flex-1 py-2.5 rounded border border-white/20 text-white/70 text-xs font-bold hover:bg-white/5 transition"
              >
                {t("close")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Important Alert */}
      {showImportantAlert && latestImportantNotification && (
        <div className="mb-3">
          <div className={`rounded-lg p-3 ${
            latestImportantNotification.mode === "warning" 
              ? "bg-gradient-to-r from-red-900/60 to-red-900/30 border-2 border-red-500 animate-pulse"
              : "bg-gradient-to-r from-purple-900/60 to-purple-900/30 border-2 border-purple-500"
          }`}>
            <div className="flex items-start gap-2">
              <div className="flex-shrink-0">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                  latestImportantNotification.mode === "warning" 
                    ? "bg-red-500/20" 
                    : "bg-purple-500/20"
                }`}>
                  <span className={latestImportantNotification.mode === "warning" ? "text-red-400 text-lg" : "text-purple-400 text-lg"}>
                    {latestImportantNotification.mode === "warning" ? "⚠️" : "🎁"}
                  </span>
                </div>
              </div>
              <div className="flex-1">
                <h4 className={`text-xs font-black uppercase tracking-wider mb-1 ${
                  latestImportantNotification.mode === "warning" ? "text-red-400" : "text-purple-400"
                }`}>
                  {latestImportantNotification.mode === "warning" ? t("important_system_warning") : t("promo_activity_notice")}
                </h4>
                <p className="text-xs text-white/80 leading-relaxed">
                  {importantMessage.length > 100 
                    ? importantMessage.substring(0, 100) + "..." 
                    : importantMessage}
                </p>
              </div>
              <button
                onClick={() => navigate("/notifications")}
                className={`hit-area flex-shrink-0 text-[10px] font-bold px-3 py-1.5 rounded-lg transition-all duration-200 whitespace-nowrap border ${
                  latestImportantNotification.mode === "warning"
                    ? "bg-red-500/20 hover:bg-red-500/30 text-red-400 border-red-500/30"
                    : "bg-purple-500/20 hover:bg-purple-500/30 text-purple-400 border-purple-500/30"
                }`}
              >
                {t("view_details")} →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Notifications and Bonuses */}
      {(unreadNotificationCount > 0 || unclaimedBonusCount > 0) && (
        <div className="mb-3 space-y-2">
          {unreadNotificationCount > 0 && (
            <div className="bg-gradient-to-r from-blue-900/40 to-blue-900/20 border border-blue-500/50 rounded-lg px-1 py-2 flex items-center justify-between cursor-pointer hover:bg-blue-900/60 transition-all duration-200">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-blue-300">
                  {/* {t("you_have")}  {t("unread_notifications_suffix")} <span className="text-white font-black text-sm">{unreadNotificationCount}</span> */}
 {getLanguage() == "ch" ? `您有 ${unreadNotificationCount} 条未读通知` : `မဖတ်ရသေးသော အသိပေးချက် ${unreadNotificationCount} ခုရှိနေသည်။`}

                </span>
              </div>
              <button 
                onClick={() => navigate("/notifications")}
                className="hit-area text-[10px] bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 px-2 py-1 rounded transition"
              >
                {t("view")}
              </button>
            </div>
          )}
          
          {unclaimedBonusCount > 0 && (
            <div className="bg-gradient-to-r from-[#D4AF37]/20 to-[#D4AF37]/5 border border-[#D4AF37]/50 rounded-lg px-1 py-2 flex items-center justify-between cursor-pointer hover:bg-[#D4AF37]/30 transition-all duration-200">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#D4AF37]">
                  {t("you_have")}  {t("unclaimed_bonuses_suffix")}<span className="text-white font-black text-sm">{unclaimedBonusCount}</span> {t("exist")}
                </span>
              </div>
              <button 
                onClick={() => navigate("/notifications")}
                className="hit-area text-[10px] bg-[#D4AF37]/20 hover:bg-[#D4AF37]/30 text-[#D4AF37] px-2 py-1 rounded transition"
              >
                {t("claim")}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Recharge Restriction Banner */}
      {needsRechargeRestriction && (
        <div className="mb-3 px-3 py-2 rounded bg-red-900/60 border-2 border-red-500/70 flex items-center gap-2">
          <span className="text-red-400 text-sm">⚠️</span>
          <p className="text-xs font-bold text-red-400 flex-1">
            {t("need_recharge_message")}
          </p>
          <button
            onClick={() => navigate("/recharge")}
            className="hit-area bg-red-500/30 hover:bg-red-500/50 text-red-300 text-[10px] font-bold px-2 py-1 rounded transition"
          >
            {t("recharge_now")}
          </button>
        </div>
      )}

      {/* System Paused Banner */}
      {!bettingSystemOpen && !needsRechargeRestriction && (
        <div data-system-pause role="status" className="mb-2 flex items-start gap-2 rounded-xl border border-[var(--gold)]/30 bg-[var(--gold)]/10 px-3 py-3 text-[var(--gold)]">
          <span aria-hidden="true" className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current text-xs">Ⅱ</span>
          <div><p className="text-xs font-bold leading-relaxed">{t("system_paused")}</p><p className="mt-1 text-[10px] leading-relaxed text-white/70">{t("system_pause_help")}</p></div>
        </div>
      )}

      {/* Current Round Info */}
      {drawingResults.length>0&&<div className="mb-1 flex items-center justify-between gap-2 rounded border border-[var(--gold)]/30 p-2"><span className="text-xs text-white/70">{t('drawing_results')}</span><span className="text-xs text-[var(--gold)]">{drawingResults.map(translateResult).join(' • ')}</span></div>}

      {/* Confirm Bet Modal */}
      {showConfirm && (
        <div ref={confirmRef} role="dialog" aria-modal="true" aria-label={t("confirm_bet")} className="fixed inset-0 z-[99999999] bg-black/75 flex items-center justify-center px-4">
          <div className="bg-[var(--bg-primary)] border-2 border-[var(--gold)] rounded-xl p-5 w-full max-w-sm relative overflow-hidden">
            
            {isPlacing && (
              <div className="absolute inset-0 bg-black/80 backdrop-blur-sm z-10 flex items-center justify-center">
                <div className="text-center">
                  <div className="relative w-12 h-12 mx-auto mb-3">
                    <div className="absolute inset-0 rounded-full border-3 border-[var(--gold)]/20"></div>
                    <div className="absolute inset-0 rounded-full border-3 border-[var(--gold)] border-t-transparent animate-spin"></div>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <FaCoins className="text-[var(--gold)] text-base animate-pulse" />
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-center gap-1 mb-2">
                    <span className="text-sm font-bold text-[var(--gold)]">{t("betting")}</span>
                    <div className="flex gap-0.5">
                      <div className="w-1 h-1 bg-[var(--gold)] rounded-full animate-bounce" style={{ animationDelay: '0s' }} />
                      <div className="w-1 h-1 bg-[var(--gold)] rounded-full animate-bounce" style={{ animationDelay: '0.2s' }} />
                      <div className="w-1 h-1 bg-[var(--gold)] rounded-full animate-bounce" style={{ animationDelay: '0.4s' }} />
                    </div>
                  </div>
                  
                  <p className="text-[10px] text-white/40">{t("processing_bet")}</p>
                </div>
              </div>
            )}
            
            <div className={isPlacing ? "opacity-30 blur-sm pointer-events-none" : ""}>
              <h3 className="text-sm font-black text-[var(--gold)] text-center mb-4 uppercase tracking-wider">
                {t("confirm_bet")}
              </h3>

              {selectedAnimals.length === 1 && (
                <div className="bg-black/40 rounded-lg p-3 mb-4 text-center border border-[var(--casino-green)]/30">
                  <p className="text-white/40 text-[10px] uppercase tracking-widest mb-1">{t("animal")}</p>
                  <p className="text-[var(--gold)] text-xl font-black">{selectedAnimalLabels[0]}</p>
                </div>
              )}

              {selectedAnimals.length === 2 && (
                <div className="bg-black/40 rounded-lg p-3 mb-4 border border-[var(--casino-green)]/30">
                  <p className="text-white/40 text-[10px] uppercase tracking-widest mb-2 text-center">{t("combination_bet")}</p>
                  <div className="flex items-center justify-center gap-3">
                    <span className="text-[var(--gold)] text-base font-black">{selectedAnimalLabels[0]}</span>
                    <span className="text-white/30 text-sm font-bold">+</span>
                    <span className="text-[var(--gold)] text-base font-black">{selectedAnimalLabels[1]}</span>
                  </div>
                </div>
              )}

              {selectedAnimals.length === 3 && (
                <div className="mb-4">
                  <p className="text-white/40 text-[10px] uppercase tracking-widest text-center mb-2">
                    {t("split_into_combinations")}
                  </p>
                  <div className="space-y-1.5">
                    {twoPairs.map(([a, b], i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between bg-black/40 rounded-lg px-3 py-2 border border-[var(--casino-green)]/30"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-white/25 text-[10px] font-bold w-5">#{i + 1}</span>
                          <span className="text-[var(--gold)] text-sm font-black">{getAnimalLabel(a)}</span>
                          <span className="text-white/30 text-xs">+</span>
                          <span className="text-[var(--gold)] text-sm font-black">{getAnimalLabel(b)}</span>
                        </div>
                        <span className="text-white/50 text-xs font-bold tabular-nums">
                          {amount.toLocaleString()} {translate("currency_short")}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-black/50 rounded-lg px-4 py-3 mb-5 border border-[var(--gold)]/20">
                {isThreeBet ? (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[10px] text-white/35">
                      <span>{t("per_bet_amount")}</span>
                      <span className="tabular-nums">{amount.toLocaleString()} {translate("currency_short")}</span>
                    </div>
                    <div className="flex justify-between text-[10px] text-white/35">
                      <span>× 3 {t("combinations")}</span>
                      <span className="tabular-nums">= {totalAmount.toLocaleString()} {translate("currency_short")}</span>
                    </div>
                    <div className="h-px bg-white/10" />
                    <div className="flex justify-between items-center pt-0.5">
                      <span className="text-xs text-white/60 font-bold">{t("total_deduction")}</span>
                      <span className="text-[var(--gold)] text-base font-black tabular-nums">
                        {totalAmount.toLocaleString()} {translate("currency_short")}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-white/60 font-bold">{t("bet_amount")}</span>
                    <span className="text-[var(--gold)] text-lg font-black tabular-nums">
                      {amount.toLocaleString()} {translate("currency_short")}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => setShowConfirm(false)}
                  disabled={isPlacing}
                  className="flex-1 py-2.5 rounded border border-white/20 text-white/70 text-xs font-bold hover:bg-white/5 transition"
                >
                  {t("cancel")}
                </button>
                <button
                  onClick={handleConfirmBet}
                  disabled={isPlacing}
                  className="flex-1 py-2.5 rounded bg-gradient-to-b from-[var(--gold)] to-[var(--gold-dim)] text-[var(--casino-dark-red)] font-black text-xs disabled:opacity-50 transition"
                >
                  {isPlacing ? t("betting") : t("confirm")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )} 

      {/* Animal Selection */}
      <div className="flex-grow overflow-y-auto pr-1 space-y-3">
        <div>
          <h3 className="text-xs font-black uppercase text-[var(--gold)] mb-1 inline-block pl-2 relative">
            <span className="left-0 absolute transform -translate-y-1/2 w-0.5 h-3.5 bg-gradient-to-b from-[var(--casino-dark-red)] to-[var(--gold)]" />
            {t("select_animals")}
            {selectedAnimals.length > 0 && (
              <span className="ml-2 text-[10px] bg-[var(--gold)] text-[var(--casino-dark-red)] px-1.5 py-0.5 rounded-full">
                {selectedAnimals.length}/3
              </span>
            )}
          </h3>

          <div className="grid grid-cols-6 gap-0.5">
            {ANIMALS.map((animal) => {
              const imageSrc = selectedAnimals.includes(animal.id) ? animal.selectedImage : animal.image
              return (
                <button
                  key={animal.id}
                  aria-label={getAnimalLabel(animal)}
                  aria-pressed={selectedAnimals.includes(animal.id)}
                  onClick={() => handleAnimalClick(animal.id)}
                  onPointerEnter={() => prefetchSelectedImage(animal.selectedImage)}
                  onFocus={() => prefetchSelectedImage(animal.selectedImage)}
                  disabled={!canBet || !bettingSystemOpen || isPlacing || needsRechargeRestriction}
                  className={`aspect-square border-2 rounded transition-all duration-200 flex items-center justify-center overflow-hidden ${
                    !canBet || !bettingSystemOpen || needsRechargeRestriction
                      ? "opacity-50 cursor-not-allowed"
                      : selectedAnimals.includes(animal.id)
                      ? "bg-gradient-to-b from-[var(--casino-dark-red)] to-[var(--casino-dark-red)] border-[var(--gold)] scale-98 shadow-lg"
                      : "bg-gradient-to-b from-[var(--bg-secondary)] to-[var(--bg-primary)] border-[var(--casino-green)]"
                  }`}
                >
                  <img loading="lazy" decoding="async" src={imageSrc} alt={getAnimalLabel(animal)} className="w-full h-full object-cover" />
                  
                </button>
              )
            })}
          </div>
        </div>

        

        {/* Bet Amount Input */}
        <div>
          <h3 className="text-xs font-black uppercase tracking-wider text-[var(--gold)] mb-2 inline-block pl-2 relative">
            <span className="absolute left-0 top-1/2 transform -translate-y-1/2 w-0.5 h-3.5 bg-gradient-to-b from-[var(--casino-dark-red)] to-[var(--gold)]" />
            {t("bet_amount")} / {(user?.balance ?? balance).toLocaleString()} {translate("currency_short")}
          </h3>

          <div className="relative mb-1">
            <FaCoins className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--gold)] text-lg" />
            <input
              ref={inputRef}
              aria-label={t("bet_amount")}
              type="number"
              inputMode="numeric"
              value={betAmount}
              onChange={(e) => setBetAmount(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); dismissKeyboard() }
              }}
              placeholder={`${t("min_bet")} ${MIN_BET.toLocaleString()} ${translate("currency_short")}`}
              disabled={!effectiveCanBet || isPlacing || needsRechargeRestriction}
              className={`w-full bg-gradient-to-b from-black/60 to-[var(--bg-secondary)]/60 border-2 text-white text-sm font-bold pl-10 pr-3 py-2.5 rounded transition-colors ${
                !effectiveCanBet || needsRechargeRestriction
                  ? "opacity-50 cursor-not-allowed border-[var(--casino-dark-red)]"
                  : amountError
                  ? "border-red-500"
                  : "border-[var(--casino-dark-red)]"
              }`}
            />
          </div>

          {amountError && (
            <p className="text-red-400 text-[10px] font-bold px-1 mb-1">{amountError}</p>
          )}

          {isThreeBet && amount >= MIN_BET && !amountError && (
            <p className="text-[10px] text-white/35 text-right pr-1">
              {t("three_combinations")} ={" "}
              <span className="text-[var(--gold)] font-black">{totalAmount.toLocaleString()} {translate("currency_short")}</span> {t("total")}
            </p>
          )}

          <p className="text-[10px] text-white/20 px-1">
            {t("min_bet")} {MIN_BET.toLocaleString()} {translate("currency_short")}
          </p>
        </div>
      </div>

      {/* Balance Display */}
      <div className="text-center text-xs font-bold text-[var(--gold)] mb-1">
        {t("current_balance")}: {(user?.balance ?? balance).toLocaleString()} {translate("currency_short")}
      </div>

      {/* <div className="flex-shrink-0 pt-2 mt-auto mb-20 sticky bottom-20"> */}
      <div className=" flex-shrink-0 pt-2 mb-0 bottom-10 sticky">
        <button
          onClick={handleOpenConfirm}
          disabled={isBetDisabled}
          className={`w-full py-3.5 px-4 rounded font-black uppercase tracking-wider text-xs flex items-center justify-center gap-2 border-2 ${
            isBetDisabled
              ? "bg-[var(--casino-green)] text-white/30 border-gray-600/50 cursor-not-allowed"
              : "bg-gradient-to-b from-[var(--gold)] to-[var(--gold-dim)] text-[var(--casino-dark-red)] border-[var(--gold)]"
          }`}
        >
          {getBetButtonLabel()}
        </button>
      </div>

{/* <br />
<br />
<br />
<br /> */}

    </div>
  )
}

export default BettingTab;
