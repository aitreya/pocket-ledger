import {
  AirplaneTiltIcon as AirplaneTilt,
  ArrowCounterClockwiseIcon as ArrowCounterClockwise,
  ArrowRightIcon as ArrowRight,
  ArrowsClockwiseIcon as ArrowsClockwise,
  ArrowsLeftRightIcon as ArrowsLeftRight,
  ArrowUUpLeftIcon as ArrowUUpLeft,
  BasketIcon as Basket,
  BookmarkSimpleIcon as BookmarkSimple,
  BookOpenIcon as BookOpen,
  BankIcon as Bank,
  BriefcaseIcon as Briefcase,
  BusIcon as Bus,
  CaretDownIcon as CaretDown,
  CaretLeftIcon as CaretLeft,
  CaretRightIcon as CaretRight,
  CaretUpIcon as CaretUp,
  CarIcon as Car,
  ChartLineUpIcon as ChartLineUp,
  ChartPieIcon as ChartPie,
  ChatTextIcon as ChatText,
  CheckIcon as Check,
  CheckCircleIcon as CheckCircle,
  ChecksIcon as Checks,
  CircleIcon as Circle,
  ClockCounterClockwiseIcon as ClockCounterClockwise,
  CloudIcon as Cloud,
  CloudArrowUpIcon as CloudArrowUp,
  CoffeeIcon as Coffee,
  CpuIcon as Cpu,
  CreditCardIcon as CreditCard,
  DatabaseIcon as Database,
  DeviceMobileIcon as DeviceMobile,
  DotsThreeIcon as DotsThree,
  DownloadIcon as Download,
  DropIcon as Drop,
  EnvelopeIcon as Envelope,
  ExportIcon as Export,
  FileTextIcon as FileText,
  FolderSimpleIcon as FolderSimple,
  FilmSlateIcon as FilmSlate,
  FirstAidIcon as FirstAid,
  FingerprintIcon as Fingerprint,
  FunnelSimpleIcon as FunnelSimple,
  GameControllerIcon as GameController,
  GiftIcon as Gift,
  GitBranchIcon as GitBranch,
  GitMergeIcon as GitMerge,
  GraduationCapIcon as GraduationCap,
  HamburgerIcon as Hamburger,
  HandCoinsIcon as HandCoins,
  HashIcon as Hash,
  HourglassIcon as Hourglass,
  HouseIcon as House,
  InfoIcon as Info,
  LightningIcon as Lightning,
  LockSimpleIcon as LockSimple,
  MagnifyingGlassIcon as MagnifyingGlass,
  MinusCircleIcon as MinusCircle,
  MoneyIcon as Money,
  MusicNotesIcon as MusicNotes,
  PawPrintIcon as PawPrint,
  PencilSimpleIcon as PencilSimple,
  PillIcon as Pill,
  PlusIcon as Plus,
  PlusCircleIcon as PlusCircle,
  ProhibitIcon as Prohibit,
  ReceiptIcon as Receipt,
  ShoppingBagIcon as ShoppingBag,
  ShoppingCartIcon as ShoppingCart,
  SignOutIcon as SignOut,
  SlidersHorizontalIcon as SlidersHorizontal,
  SparkleIcon as Sparkle,
  TagIcon as Tag,
  TelevisionIcon as Television,
  TicketIcon as Ticket,
  TrainIcon as Train,
  TrashIcon as Trash,
  TShirtIcon as TShirt,
  UserIcon as User,
  UserCircleIcon as UserCircle,
  UserPlusIcon as UserPlus,
  UsersIcon as Users,
  WalletIcon as Wallet,
  WarningIcon as Warning,
  WarningCircleIcon as WarningCircle,
  WifiHighIcon as WifiHigh,
  WrenchIcon as Wrench,
  XIcon as X,
  XCircleIcon as XCircle,
  GearIcon as Gear,
  ScrollIcon as Scroll,
  SquaresFourIcon as SquaresFour,
  StorefrontIcon as Storefront,
  BackspaceIcon as Backspace,
  CalendarBlankIcon as CalendarBlank,
  DotsThreeVerticalIcon as DotsThreeVertical,
  PhoneIcon as Phone,
  ListChecksIcon as ListChecks,
  NoteIcon as Note,
  StackIcon as Stack,
  type IconProps,
  type IconWeight,
} from "phosphor-react-native";
import type { ComponentType } from "react";
import type { ColorValue, StyleProp, ViewStyle } from "react-native";

type PhosphorIcon = ComponentType<IconProps>;

/**
 * App icon set: Phosphor (plan/redesign/design-system.md §3).
 *
 * Accepts a Phosphor name ("ForkKnife") or a legacy Ionicons name
 * ("chevron-forward", "trash-outline"), so call sites converted from Ionicons
 * keep their names. A legacy name without `-outline` maps to the filled weight,
 * which matches Ionicons' solid look.
 */
const REGISTRY: Record<string, PhosphorIcon> = {
  AirplaneTilt, Bank, ArrowCounterClockwise, ArrowRight, ArrowsClockwise, ArrowsLeftRight,
  ArrowUUpLeft, Basket, BookmarkSimple, BookOpen, Briefcase, Bus, CaretDown, CaretLeft,
  CaretRight, CaretUp, Car, ChartLineUp, ChartPie, Check, CheckCircle, Checks, Circle,
  ClockCounterClockwise, Cloud, CloudArrowUp, Coffee, Cpu, CreditCard, Database,
  DeviceMobile, DotsThree, Download, Drop, Envelope, Export, FileText, FilmSlate,
  FirstAid, Fingerprint, FunnelSimple, GameController, Gift, GitBranch, GitMerge,
  GraduationCap, Hamburger, HandCoins, Hash, Hourglass, House, Info, Lightning, LockSimple,
  MagnifyingGlass, MinusCircle, Money, MusicNotes, PawPrint, PencilSimple, Pill, Plus,
  PlusCircle, Prohibit, Receipt, ShoppingBag, ShoppingCart, SignOut, SlidersHorizontal,
  Sparkle, Tag, Television, Ticket, Train, Trash, TShirt, User, UserCircle, UserPlus,
  Users, Wallet, Warning, WarningCircle, WifiHigh, Wrench, X, XCircle, Gear, Scroll,
  SquaresFour, Storefront, Backspace, CalendarBlank, DotsThreeVertical, Phone, ListChecks, Note,
  Stack, ChatText, FolderSimple,
};

/** Legacy Ionicons base name (without `-outline`) → Phosphor name. */
const LEGACY: Record<string, string> = {
  "add": "Plus",
  "add-circle": "PlusCircle",
  "airplane": "AirplaneTilt",
  "alert-circle": "WarningCircle",
  "arrow-forward": "ArrowRight",
  "arrow-undo": "ArrowUUpLeft",
  "bag": "ShoppingBag",
  "bag-handle": "ShoppingBag",
  "ban": "Prohibit",
  "basket": "Basket",
  "book": "BookOpen",
  "bookmark": "BookmarkSimple",
  "briefcase": "Briefcase",
  "build": "Wrench",
  "bus": "Bus",
  "cafe": "Coffee",
  "car": "Car",
  "card": "CreditCard",
  "cart": "ShoppingCart",
  "cash": "Money",
  "checkmark": "Check",
  "checkmark-circle": "CheckCircle",
  "checkmark-done": "Checks",
  "chevron-back": "CaretLeft",
  "chevron-down": "CaretDown",
  "chevron-forward": "CaretRight",
  "chevron-up": "CaretUp",
  "close": "X",
  "close-circle": "XCircle",
  "cloud-upload": "CloudArrowUp",
  "construct": "Wrench",
  "create": "PencilSimple",
  "document-attach": "FileText",
  "document-text": "FileText",
  "download": "Download",
  "ellipse": "Circle",
  "ellipsis-horizontal": "DotsThree",
  "fast-food": "Hamburger",
  "film": "FilmSlate",
  "filter": "FunnelSimple",
  "fitness": "Lightning",
  "flash": "Lightning",
  "game-controller": "GameController",
  "gift": "Gift",
  "git-merge": "GitMerge",
  "git-network": "GitBranch",
  "hardware-chip": "Cpu",
  "home": "House",
  "hourglass": "Hourglass",
  "information-circle": "Info",
  "lock-closed": "LockSimple",
  "log-out": "SignOut",
  "mail": "Envelope",
  "medical": "FirstAid",
  "medkit": "FirstAid",
  "musical-notes": "MusicNotes",
  "options": "SlidersHorizontal",
  "paw": "PawPrint",
  "people": "Users",
  "person": "User",
  "person-add": "UserPlus",
  "person-circle": "UserCircle",
  "phone-portrait": "DeviceMobile",
  "pie-chart": "ChartPie",
  "pricetag": "Tag",
  "pricetags": "Tag",
  "receipt": "Receipt",
  "refresh": "ArrowsClockwise",
  "refresh-circle": "ArrowCounterClockwise",
  "remove-circle": "MinusCircle",
  "restaurant": "Hamburger",
  "school": "GraduationCap",
  "search": "MagnifyingGlass",
  "server": "Database",
  "settings": "Gear",
  "share": "Export",
  "shirt": "TShirt",
  "sparkles": "Sparkle",
  "swap-horizontal": "ArrowsLeftRight",
  "ticket": "Ticket",
  "time": "ClockCounterClockwise",
  "train": "Train",
  "trash": "Trash",
  "trending-up": "ChartLineUp",
  "tv": "Television",
  "wallet": "Wallet",
  "water": "Drop",
  "wifi": "WifiHigh",
  "warning": "Warning",
  // App-specific names used by the old tab bar / feature code.
  "ledger": "Scroll",
  "split": "Users",
  "index": "SquaresFour",
  "advanced": "Cpu",
};

export type IconName = string;

export function resolveIcon(name: IconName): { Icon: PhosphorIcon; legacyFilled: boolean } {
  const direct = REGISTRY[name];
  if (direct) return { Icon: direct, legacyFilled: false };
  const outline = name.endsWith("-outline");
  const base = outline ? name.slice(0, -"-outline".length) : name;
  const mapped = LEGACY[base];
  const Icon = (mapped && REGISTRY[mapped]) || DotsThree;
  if (__DEV__ && !mapped) console.warn(`[AppIcon] unknown icon "${name}"`);
  // Legacy solid glyphs used for status (checkmark-circle, close-circle) read
  // best filled. Chevrons, close and add stay regular so they don't look heavy.
  const solidOk = !outline && /circle|people|settings|bookmark|sparkles|trash/.test(base);
  return { Icon, legacyFilled: solidOk };
}

interface AppIconProps {
  name: IconName;
  size?: number;
  color?: ColorValue;
  weight?: IconWeight;
  style?: StyleProp<ViewStyle>;
}

export function AppIcon({ name, size = 20, color, weight, style }: AppIconProps) {
  const { Icon, legacyFilled } = resolveIcon(name);
  return (
    <Icon
      size={size}
      color={color as string | undefined}
      weight={weight ?? (legacyFilled ? "fill" : "regular")}
      style={style as IconProps["style"]}
    />
  );
}
