
import React, { useEffect, useMemo, useRef, useState } from "react";
import { HashRouter, Routes, Route, useNavigate, useParams, Link } from "react-router-dom";
import { v4 as uuidv4 } from "uuid";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import "jspdf-autotable";
import { Check, Copy, Download, FileDown, FileSpreadsheet, Image, MapPin, MessageSquare, Phone, Plus, Send, Trash2, Upload, Wand2, ArrowLeft, QrCode, Pencil, Save, Table2 } from "lucide-react";
import { motion } from "framer-motion";

// shadcn/ui components
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

// ---------------------- Types ----------------------

type Guest = {
  id: string;
  firstName: string;
  lastName?: string;
  phone: string; // digits only or +972...
  group?: string; // side / table hints
  token: string; // RSVP link token
  sent?: boolean; // message sent flag
  responded?: boolean;
  coming?: boolean | null;
  adults?: number; // # of adults
  kids?: number; // # of kids/meals
  mehadrin?: boolean; // כשרות מהדרין
  vegetarian?: boolean; // צמחוני/טבעוני
  notes?: string;
  updatedAt?: string; // ISO
};

// Event & Template configuration
interface EventConfig {
  brideName: string;
  groomName: string;
  eventName: string; // e.g. "החתונה שלנו"
  date: string; // 2025-10-20
  time: string; // 19:30
  hallName: string; // שם האולם
  address: string; // כתובת
  googleMapsQuery: string; // will be auto from address if empty
  wazeQuery: string; // will be auto from address if empty
  invitationImageDataUrl?: string; // uploaded invite
}

interface TemplateConfig {
  messageTemplate: string; // WhatsApp text with placeholders
  language: "he" | "en";
}

// ---------------------- Storage Helpers ----------------------

const LS_KEYS = {
  guests: "wedding_rsvp_guests_v1",
  event: "wedding_rsvp_event_v1",
  template: "wedding_rsvp_template_v1",
};

const loadGuests = (): Guest[] => {
  try {
    const raw = localStorage.getItem(LS_KEYS.guests);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Guest[];
    return parsed;
  } catch {
    return [];
  }
};

const saveGuests = (guests: Guest[]) => {
  localStorage.setItem(LS_KEYS.guests, JSON.stringify(guests));
};

const defaultEventConfig: EventConfig = {
  brideName: "רות",
  groomName: "נתאי",
  eventName: "החתונה שלנו",
  date: "2025-10-20",
  time: "19:30",
  hallName: "חצי גן, עמק האלה",
  address: "עמק האלה",
  googleMapsQuery: "",
  wazeQuery: "",
  invitationImageDataUrl: undefined,
};

const loadEvent = (): EventConfig => {
  try {
    const raw = localStorage.getItem(LS_KEYS.event);
    if (!raw) return defaultEventConfig;
    return { ...defaultEventConfig, ...(JSON.parse(raw) as EventConfig) };
  } catch {
    return defaultEventConfig;
  }
};

const saveEvent = (e: EventConfig) => localStorage.setItem(LS_KEYS.event, JSON.stringify(e));

const defaultTemplate: TemplateConfig = {
  language: "he",
  messageTemplate:
    "היי {{firstName}}! כאן {{groomName}} ו{{brideName}} 😊\n\nאנחנו מתרגשים להזמין אותך ל{{eventName}} ב-{{date}} בשעה {{time}} ב{{hallName}} ({{address}}).\n\nמסלול הגעה:\n• וויז: {{wazeLink}}\n• גוגל מפות: {{mapsLink}}\n\nנשמח לדעת אם תגיעו וכמה אורחים מגיעים. ל-אישור הגעה מהיר: {{rsvpLink}}\n\nאם יש העדפות כשרות (מהדרין), צמחוני/טבעוני או מנות ילדים – אפשר לבחור שם. תודה! 💕",
};

const loadTemplate = (): TemplateConfig => {
  try {
    const raw = localStorage.getItem(LS_KEYS.template);
    if (!raw) return defaultTemplate;
    return { ...defaultTemplate, ...(JSON.parse(raw) as TemplateConfig) };
  } catch {
    return defaultTemplate;
  }
};

const saveTemplate = (t: TemplateConfig) => localStorage.setItem(LS_KEYS.template, JSON.stringify(t));

// ---------------------- Utils ----------------------

const sanitizePhone = (raw: string) => raw.replace(/[^+\d]/g, "");

const toE164IL = (raw: string) => {
  // Best-effort: if starts with '+', use as is (remove '+'); if starts with '0', assume Israel +972
  const s = sanitizePhone(raw);
  if (!s) return "";
  if (s.startsWith("+")) return s.substring(1);
  if (s.startsWith("972")) return s;
  if (s.startsWith("0")) return `972${s.substring(1)}`;
  // otherwise assume already with country code provided w/o + (e.g., 972...) or another country
  return s;
};

const makeMapsLink = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
const makeWazeLink = (address: string) => `https://waze.com/ul?q=${encodeURIComponent(address)}&navigate=yes`;

const formatDateHuman = (iso: string) => {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("he-IL", { year: "numeric", month: "2-digit", day: "2-digit" });
  } catch {
    return iso;
  }
};

const nowISO = () => new Date().toISOString();

// Build RSVP link for a given token
const buildRsvpLink = (token: string) => {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}#/rsvp/${token}`;
};

// Build WhatsApp text by replacing placeholders
const buildMessageForGuest = (g: Guest, event: EventConfig, template: TemplateConfig) => {
  const mapsLink = event.googleMapsQuery?.trim() ? event.googleMapsQuery : makeMapsLink(event.address);
  const wazeLink = event.wazeQuery?.trim() ? event.wazeQuery : makeWazeLink(event.address);
  const rsvpLink = buildRsvpLink(g.token);
  const dict: Record<string, string> = {
    firstName: g.firstName || "חבר יקר",
    lastName: g.lastName || "",
    groomName: event.groomName,
    brideName: event.brideName,
    eventName: event.eventName,
    date: formatDateHuman(event.date),
    time: event.time,
    hallName: event.hallName,
    address: event.address,
    mapsLink,
    wazeLink,
    rsvpLink,
  };
  let txt = template.messageTemplate;
  Object.entries(dict).forEach(([k, v]) => {
    txt = txt.replaceAll(`{{${k}}}`, v);
  });

  // If we have an invitation image, add a line with a link (deep-links can't attach media automatically)
  if (event.invitationImageDataUrl) {
    txt += `\n\nהזמנה: ${buildRsvpLink(g.token)}?view=invite`;
  }
  return txt.trim();
};

const buildWhatsAppHref = (guest: Guest, text: string) => {
  const phoneE164NoPlus = toE164IL(guest.phone);
  const encoded = encodeURIComponent(text);
  return `https://api.whatsapp.com/send?phone=${phoneE164NoPlus}&text=${encoded}`;
};

// ---------------------- Data hooks ----------------------

function useGuests() {
  const [guests, setGuests] = useState<Guest[]>(loadGuests());
  useEffect(() => { saveGuests(guests); }, [guests]);
  return { guests, setGuests };
}

function useEventConfig() {
  const [event, setEvent] = useState<EventConfig>(loadEvent());
  useEffect(() => { saveEvent(event); }, [event]);
  return { event, setEvent };
}

function useTemplate() {
  const [template, setTemplate] = useState<TemplateConfig>(loadTemplate());
  useEffect(() => { saveTemplate(template); }, [template]);
  return { template, setTemplate };
}

// ---------------------- Components ----------------------

const HeaderBar: React.FC = () => {
  return (
    <div className="sticky top-0 z-40 backdrop-blur bg-gradient-to-r from-rose-50/70 to-amber-50/70 border-b">
      <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <motion.div initial={{ rotate: -10, scale: 0.9 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: "spring", stiffness: 200 }} className="p-2 rounded-2xl bg-white shadow">
            <QrCode className="w-6 h-6" />
          </motion.div>
          <div>
            <div className="text-xl font-semibold">אישורי הגעה בוואטסאפ</div>
            <div className="text-xs text-muted-foreground">שליחה אישית + בוט תשובות + טבלת מעקב וייצוא</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/">
            <Button variant="outline" size="sm"><Table2 className="w-4 h-4 mr-1"/>ניהול</Button>
          </Link>
        </div>
      </div>
    </div>
  );
};

const AdminPage: React.FC = () => {
  const { guests, setGuests } = useGuests();
  const { event, setEvent } = useEventConfig();
  const { template, setTemplate } = useTemplate();
  const [selectedGuestId, setSelectedGuestId] = useState<string | null>(guests[0]?.id ?? null);

  useEffect(() => {
    if (!selectedGuestId && guests.length) setSelectedGuestId(guests[0].id);
  }, [guests, selectedGuestId]);

  const selectedGuest = useMemo(() => guests.find(g => g.id === selectedGuestId) || null, [guests, selectedGuestId]);

  const addGuest = (g: Partial<Guest>) => {
    const token = uuidv4();
    const id = uuidv4();
    const guest: Guest = {
      id, token,
      firstName: g.firstName?.trim() || "אורח",
      lastName: g.lastName?.trim() || "",
      phone: g.phone ? sanitizePhone(g.phone) : "",
      group: g.group || "",
      sent: false,
      responded: false,
      coming: null,
      adults: 1,
      kids: 0,
      mehadrin: false,
      vegetarian: false,
      notes: "",
      updatedAt: nowISO(),
    };
    setGuests(prev => [guest, ...prev]);
  };

  const handleCSV = (file: File) => {
    Papa.parse(file, {
      header: true,
      encoding: "UTF-8",
      complete: (res) => {
        const rows = res.data as any[];
        rows.forEach(r => {
          if (!r) return;
          const firstName = (r.firstName || r.first_name || r.שם || "").toString();
          const lastName = (r.lastName || r.last_name || r.משפחה || "").toString();
          const phone = (r.phone || r.טלפון || r.נייד || "").toString();
          const group = (r.group || r.קבוצה || "").toString();
          if (phone || firstName) addGuest({ firstName, lastName, phone, group });
        });
      }
    });
  };

  const onImageUpload = (f: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      setEvent({ ...event, invitationImageDataUrl: reader.result as string });
    };
    reader.readAsDataURL(f);
  };

  const guestsForTable = guests;

  const whatsText = useMemo(() => selectedGuest ? buildMessageForGuest(selectedGuest, event, template) : "", [selectedGuest, event, template]);

  const onExportExcel = () => {
    const rows = guests.map(g => ({
      שם: `${g.firstName} ${g.lastName ?? ""}`.trim(),
      טלפון: g.phone,
      קבוצה: g.group ?? "",
      נשלחה_הודעה: g.sent ? "כן" : "לא",
      אישר: g.responded ? (g.coming ? "מגיע" : "לא מגיע") : "עדיין לא",
      מבוגרים: g.adults ?? 0,
      ילדים: g.kids ?? 0,
      מהדרין: g.mehadrin ? "כן" : "לא",
      צמחוני_טבעוני: g.vegetarian ? "כן" : "לא",
      הערות: g.notes ?? "",
      עודכן: g.updatedAt ? new Date(g.updatedAt).toLocaleString("he-IL") : "",
      קישור_RSVP: buildRsvpLink(g.token),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "RSVP");
    XLSX.writeFile(wb, "rsvp.xlsx");
  };

  const onExportPDF = () => {
    const doc = new jsPDF({ orientation: "landscape" });
    const rows = guests.map(g => [
      `${g.firstName} ${g.lastName ?? ""}`.trim(),
      g.phone,
      g.group ?? "",
      g.sent ? "כן" : "לא",
      g.responded ? (g.coming ? "מגיע" : "לא מגיע") : "עדיין לא",
      g.adults ?? 0,
      g.kids ?? 0,
      g.mehadrin ? "כן" : "לא",
      g.vegetarian ? "כן" : "לא",
      g.notes ?? "",
      g.updatedAt ? new Date(g.updatedAt).toLocaleString("he-IL") : "",
    ]);
    (doc as any).autoTable({
      head: [["שם", "טלפון", "קבוצה", "נשלחה", "אישור", "מבוגרים", "ילדים", "מהדרין", "צמחוני/טבעוני", "הערות", "עודכן"]],
      body: rows,
      styles: { font: "helvetica", fontSize: 9 },
    });
    doc.save("rsvp.pdf");
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <div className="grid md:grid-cols-3 gap-6">
        {/* Left column: Event & Template */}
        <div className="md:col-span-1 space-y-6">
          <Card className="rounded-2xl shadow-sm">
            <CardHeader>
              <CardTitle>פרטי האירוע</CardTitle>
              <CardDescription>אלה הפרטים שיופיעו בהודעה ובדף ה-RSVP.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>שם החתן</Label>
                  <Input value={event.groomName} onChange={e=>setEvent({...event,groomName:e.target.value})}/>
                </div>
                <div>
                  <Label>שם הכלה</Label>
                  <Input value={event.brideName} onChange={e=>setEvent({...event,brideName:e.target.value})}/>
                </div>
              </div>
              <div>
                <Label>שם האירוע</Label>
                <Input value={event.eventName} onChange={e=>setEvent({...event,eventName:e.target.value})}/>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>תאריך</Label>
                  <Input type="date" value={event.date} onChange={e=>setEvent({...event,date:e.target.value})}/>
                </div>
                <div>
                  <Label>שעה</Label>
                  <Input type="time" value={event.time} onChange={e=>setEvent({...event,time:e.target.value})}/>
                </div>
              </div>
              <div>
                <Label>שם האולם</Label>
                <Input value={event.hallName} onChange={e=>setEvent({...event,hallName:e.target.value})}/>
              </div>
              <div>
                <Label>כתובת</Label>
                <Input value={event.address} onChange={e=>setEvent({...event,address:e.target.value})}/>
              </div>
              <div className="grid grid-cols-1 gap-2">
                <div>
                  <Label>קישור גוגל מפות (לא חובה)</Label>
                  <Input placeholder="ייווצר אוטומטית מהכתובת אם ריק" value={event.googleMapsQuery} onChange={e=>setEvent({...event,googleMapsQuery:e.target.value})}/>
                </div>
                <div>
                  <Label>קישור וויז (לא חובה)</Label>
                  <Input placeholder="ייווצר אוטומטית מהכתובת אם ריק" value={event.wazeQuery} onChange={e=>setEvent({...event,wazeQuery:e.target.value})}/>
                </div>
              </div>
              <div className="pt-2">
                <Label>תמונת הזמנה</Label>
                <div className="flex items-center gap-3 mt-1">
                  <Input type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0]; if(f) onImageUpload(f);}}/>
                  {event.invitationImageDataUrl && (
                    <a href={event.invitationImageDataUrl} target="_blank" rel="noreferrer" className="text-sm underline">צפה</a>
                  )}
                </div>
              </div>
            </CardContent>
            <CardFooter>
              <Badge variant="secondary" className="text-xs">נשמר אוטומטית</Badge>
            </CardFooter>
          </Card>

          <Card className="rounded-2xl shadow-sm">
            <CardHeader>
              <CardTitle>תבנית הודעת וואטסאפ</CardTitle>
              <CardDescription>אפשר להשתמש במשתנים: {"{{firstName}} {{groomName}} {{brideName}} {{eventName}} {{date}} {{time}} {{hallName}} {{address}} {{mapsLink}} {{wazeLink}} {{rsvpLink}}"}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Textarea rows={10} value={template.messageTemplate} onChange={e=>setTemplate({...template,messageTemplate:e.target.value})}/>
              <div className="text-xs text-muted-foreground">טיפ: הדבקה של שורה חדשה תופיע כהודעה מסודרת בוואטסאפ.</div>
              <Separator/>
              <div className="space-y-2">
                <Label>תצוגה מקדימה</Label>
                <Alert>
                  <AlertTitle>דוגמה עבור: {selectedGuest ? `${selectedGuest.firstName} ${selectedGuest.lastName ?? ""}` : "—"}</AlertTitle>
                  <AlertDescription className="whitespace-pre-wrap text-sm">
                    {selectedGuest ? whatsText : "בחרו אורח מהרשימה כדי לראות תצוגה מקדימה."}
                  </AlertDescription>
                </Alert>
              </div>
            </CardContent>
            <CardFooter className="justify-between">
              <Badge variant="secondary" className="text-xs">נשמר אוטומטית</Badge>
              <div className="text-xs text-muted-foreground">לתמיכה בשליחה אוטומטית אמיתית נדרש WhatsApp Business API</div>
            </CardFooter>
          </Card>
        </div>

        {/* Right column: Guests & Actions */}
        <div className="md:col-span-2 space-y-6">
          <Card className="rounded-2xl shadow-sm">
            <CardHeader className="flex md:flex-row md:items-center md:justify-between gap-3">
              <div>
                <CardTitle>רשימת אורחים</CardTitle>
                <CardDescription>ייבוא מקובץ CSV או הוספה ידנית. עמודות מומלצות: firstName,lastName,phone,group</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="csv" className="cursor-pointer">
                  <Input id="csv" type="file" accept=".csv" className="hidden" onChange={e=>{const f=e.target.files?.[0]; if(f) handleCSV(f); (e.target as any).value = null;}}/>
                  <Button variant="secondary"><Upload className="w-4 h-4 mr-1"/>ייבוא CSV</Button>
                </label>
                <Sheet>
                  <SheetTrigger asChild>
                    <Button><Plus className="w-4 h-4 mr-1"/>הוסף אורח</Button>
                  </SheetTrigger>
                  <SheetContent side="left" className="w-full sm:max-w-md">
                    <SheetHeader>
                      <SheetTitle>הוספת אורח</SheetTitle>
                    </SheetHeader>
                    <AddGuestForm onSubmit={(g)=>{addGuest(g);}}/>
                  </SheetContent>
                </Sheet>
              </div>
            </CardHeader>
            <CardContent>
              <GuestsTable guests={guestsForTable} onSelect={setSelectedGuestId} selectedId={selectedGuestId} setGuests={setGuests} event={event} template={template}/>
            </CardContent>
            <CardFooter className="flex flex-wrap gap-2">
              <Button onClick={onExportExcel} variant="outline"><FileSpreadsheet className="w-4 h-4 mr-1"/>ייצוא לאקסל</Button>
              <Button onClick={onExportPDF} variant="outline"><FileDown className="w-4 h-4 mr-1"/>ייצוא ל-PDF</Button>
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  );
};

const AddGuestForm: React.FC<{ onSubmit: (g: Partial<Guest>) => void }>=({onSubmit})=>{
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [group, setGroup] = useState("");
  const nav = useNavigate();
  return (
    <div className="mt-4 space-y-3">
      <div>
        <Label>שם פרטי</Label>
        <Input value={firstName} onChange={e=>setFirstName(e.target.value)} placeholder="למשל: דנה"/>
      </div>
      <div>
        <Label>שם משפחה (לא חובה)</Label>
        <Input value={lastName} onChange={e=>setLastName(e.target.value)} placeholder="למשל: כהן"/>
      </div>
      <div>
        <Label>טלפון (כולל קידומת מדינה או 0 בתחילת מספר ישראלי)</Label>
        <Input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="053-1234567"/>
      </div>
      <div>
        <Label>קבוצה / צד (רשות)</Label>
        <Input value={group} onChange={e=>setGroup(e.target.value)} placeholder="משפחה / חברים"/>
      </div>
      <div className="pt-2 flex gap-2">
        <Button onClick={()=>{onSubmit({firstName,lastName,phone,group}); setFirstName(""); setLastName(""); setPhone(""); setGroup(""); nav(0);}}><Plus className="w-4 h-4 mr-1"/>הוסף</Button>
      </div>
    </div>
  );
};

const GuestsTable: React.FC<{ guests: Guest[], onSelect: (id: string)=>void, selectedId: string|null, setGuests: React.Dispatch<React.SetStateAction<Guest[]>>, event: EventConfig, template: TemplateConfig }>=({ guests, onSelect, selectedId, setGuests, event, template })=>{
  const [q, setQ] = useState("");
  const [onlyPending, setOnlyPending] = useState(false);
  const filtered = guests.filter(g=>{
    const s = `${g.firstName} ${g.lastName ?? ''} ${g.phone} ${g.group ?? ''}`.toLowerCase();
    const match = s.includes(q.toLowerCase());
    const pending = !g.responded;
    return match && (!onlyPending || pending);
  });

  const markSent = (id: string, sent = true) => setGuests(prev=>prev.map(g=>g.id===id?{...g,sent,updatedAt:nowISO()}:g));
  const removeGuest = (id: string) => setGuests(prev=>prev.filter(g=>g.id!==id));
  const copyLink = async (g: Guest) => {
    await navigator.clipboard.writeText(buildRsvpLink(g.token));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input placeholder="חיפוש שם/טלפון/קבוצה" value={q} onChange={e=>setQ(e.target.value)} className="max-w-xs"/>
        <div className="flex items-center gap-2">
          <Switch checked={onlyPending} onCheckedChange={setOnlyPending}/>
          <span className="text-sm">רק ממתינים למענה</span>
        </div>
        <Badge variant="outline">סה"כ: {guests.length}</Badge>
        <Badge variant="outline">ענו: {guests.filter(g=>g.responded).length}</Badge>
        <Badge variant="outline">מגיעים: {guests.filter(g=>g.responded && g.coming).reduce((sum,g)=>sum+(g.adults??0)+(g.kids??0),0)}</Badge>
      </div>
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm rtl text-right">
          <thead className="bg-muted/50">
            <tr>
              <th className="p-2">שם</th>
              <th className="p-2">טלפון</th>
              <th className="p-2">קבוצה</th>
              <th className="p-2">סטטוס</th>
              <th className="p-2">סה"כ מוזמנים</th>
              <th className="p-2">כשרות</th>
              <th className="p-2">צמחוני</th>
              <th className="p-2">עודכן</th>
              <th className="p-2 text-center">פעולות</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(g=>{
              const msg = buildMessageForGuest(g, event, template);
              const href = buildWhatsAppHref(g, msg);
              return (
                <tr key={g.id} className={`border-t ${selectedId===g.id? 'bg-amber-50/50': ''}`}>
                  <td className="p-2 cursor-pointer" onClick={()=>onSelect(g.id)}>{g.firstName} {g.lastName}</td>
                  <td className="p-2">{g.phone}</td>
                  <td className="p-2">{g.group}</td>
                  <td className="p-2">
                    {g.responded ? (
                      <Badge variant={g.coming?"default":"destructive"}>{g.coming?"מגיע/ה":"לא מגיע/ה"}</Badge>
                    ) : (
                      <Badge variant="secondary">ממתין</Badge>
                    )}
                  </td>
                  <td className="p-2">{(g.adults??0)+(g.kids??0)}</td>
                  <td className="p-2">{g.mehadrin?"מהדרין":"—"}</td>
                  <td className="p-2">{g.vegetarian?"כן":"—"}</td>
                  <td className="p-2 whitespace-nowrap">{g.updatedAt? new Date(g.updatedAt).toLocaleString("he-IL"): "—"}</td>
                  <td className="p-2">
                    <div className="flex flex-wrap items-center gap-1 justify-center">
                      <a href={href} target="_blank" rel="noreferrer">
                        <Button size="sm"><Send className="w-4 h-4 mr-1"/>שלח</Button>
                      </a>
                      <Button size="sm" variant="outline" onClick={()=>{copyLink(g)}}><Copy className="w-4 h-4 mr-1"/>קישור</Button>
                      <Button size="sm" variant="outline" onClick={()=>markSent(g.id,true)}><Check className="w-4 h-4 mr-1"/>סומן כנשלח</Button>
                      <Link to={`/#/rsvp/${g.token}`} target="_blank">
                        <Button size="sm" variant="outline"><MessageSquare className="w-4 h-4 mr-1"/>תצוגת אורח</Button>
                      </Link>
                      <Button size="sm" variant="ghost" onClick={()=>removeGuest(g.id)} className="text-red-600 hover:text-red-700"><Trash2 className="w-4 h-4"/></Button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ---------------------- Guest RSVP Page ----------------------

const GuestRsvpPage: React.FC = () => {
  const { token } = useParams();
  const { event } = useEventConfig();
  const { guests, setGuests } = useGuests();
  const navigate = useNavigate();

  const guest = guests.find(g=>g.token===token);
  const [coming, setComing] = useState<boolean | null>(guest?.coming ?? null);
  const [adults, setAdults] = useState<number>(guest?.adults ?? 1);
  const [kids, setKids] = useState<number>(guest?.kids ?? 0);
  const [mehadrin, setMehadrin] = useState<boolean>(guest?.mehadrin ?? false);
  const [vegetarian, setVegetarian] = useState<boolean>(guest?.vegetarian ?? false);
  const [notes, setNotes] = useState<string>(guest?.notes ?? "");

  const viewInvite = new URLSearchParams(window.location.search).get("view") === "invite";

  if (!guest) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-6">
        <Card className="max-w-md w-full text-center">
          <CardHeader>
            <CardTitle>קישור לא תקין</CardTitle>
            <CardDescription>נראה שהקישור שגוי או שפג תוקפו.</CardDescription>
          </CardHeader>
          <CardFooter className="justify-center">
            <Link to="/"><Button variant="outline"><ArrowLeft className="w-4 h-4 ml-1"/>חזרה</Button></Link>
          </CardFooter>
        </Card>
      </div>
    );
  }

  const mapsLink = event.googleMapsQuery?.trim() ? event.googleMapsQuery : makeMapsLink(event.address);
  const wazeLink = event.wazeQuery?.trim() ? event.wazeQuery : makeWazeLink(event.address);

  const onSubmit = () => {
    setGuests(prev=> prev.map(g=> g.id===guest.id ? {
      ...g,
      coming,
      responded: coming!==null,
      adults: coming? adults: 0,
      kids: coming? kids: 0,
      mehadrin: coming ? mehadrin : false,
      vegetarian: coming ? vegetarian : false,
      notes: coming ? notes : g.notes,
      updatedAt: nowISO(),
    }: g));
    navigate("/thanks");
  };

  if (viewInvite && event.invitationImageDataUrl) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center p-4 bg-muted/30">
        <Card className="max-w-2xl w-full">
          <CardHeader className="text-center">
            <CardTitle>הזמנה</CardTitle>
            <CardDescription>{event.groomName} & {event.brideName}</CardDescription>
          </CardHeader>
          <CardContent>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={event.invitationImageDataUrl} alt="הזמנה" className="w-full rounded-xl shadow"/>
          </CardContent>
          <CardFooter className="justify-center">
            <Button onClick={()=>navigate(-1)} variant="outline"><ArrowLeft className="w-4 h-4 ml-1"/>חזרה</Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-[80vh] bg-gradient-to-b from-rose-50 to-white">
      <div className="max-w-2xl mx-auto px-4 py-8">
        <Card className="rounded-2xl shadow-lg overflow-hidden">
          <CardHeader className="text-center bg-white/70 backdrop-blur">
            <motion.h1 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="text-2xl font-semibold">
              {event.eventName}
            </motion.h1>
            <CardDescription className="mt-1">
              {event.groomName} & {event.brideName} — {formatDateHuman(event.date)} בשעה {event.time}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-2 text-muted-foreground">
              <MapPin className="w-4 h-4"/>
              <span>{event.hallName} · {event.address}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <a href={wazeLink} target="_blank" rel="noreferrer"><Button variant="secondary"><MapPin className="w-4 h-4 mr-1"/>וויז</Button></a>
              <a href={mapsLink} target="_blank" rel="noreferrer"><Button variant="secondary"><MapPin className="w-4 h-4 mr-1"/>גוגל מפות</Button></a>
              {event.invitationImageDataUrl && (
                <Link to={`#/rsvp/${guest.token}?view=invite`}><Button variant="outline"><Image className="w-4 h-4 mr-1"/>הזמנה</Button></Link>
              )}
            </div>
            <Separator/>
            <div className="space-y-3">
              <div className="text-lg">שלום {guest.firstName}! האם תגיעו?</div>
              <div className="flex items-center gap-3">
                <Button variant={coming===true?"default":"outline"} onClick={()=>setComing(true)}>מגיע/ה</Button>
                <Button variant={coming===false?"destructive":"outline"} onClick={()=>setComing(false)}>לא מגיע/ה</Button>
              </div>
            </div>
            {coming && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="grid grid-cols-2 gap-3">
                <div>
                  <Label>מספר מבוגרים</Label>
                  <Input type="number" min={1} value={adults} onChange={e=>setAdults(Math.max(1, Number(e.target.value||1)))} />
                </div>
                <div>
                  <Label>מספר מנות ילדים</Label>
                  <Input type="number" min={0} value={kids} onChange={e=>setKids(Math.max(0, Number(e.target.value||0)))} />
                </div>
                <div className="flex items-center gap-3">
                  <Switch checked={mehadrin} onCheckedChange={setMehadrin}/>
                  <Label>מבקש/ת כשרות מהדרין</Label>
                </div>
                <div className="flex items-center gap-3">
                  <Switch checked={vegetarian} onCheckedChange={setVegetarian}/>
                  <Label>מעדיף/ה צמחוני/טבעוני</Label>
                </div>
                <div className="col-span-2">
                  <Label>הערות (אלרגיות, נגישות...)</Label>
                  <Textarea rows={3} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="רשות"/>
                </div>
              </motion.div>
            )}
          </CardContent>
          <CardFooter className="justify-between flex-wrap gap-2">
            <div className="text-xs text-muted-foreground">הפרטים נשלחים למארגנים באופן מאובטח (בדפדפן זה).</div>
            <Button onClick={onSubmit} disabled={coming===null}><Check className="w-4 h-4 mr-1"/>שליחת תשובה</Button>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
};

const ThanksPage: React.FC = () => (
  <div className="min-h-[70vh] flex items-center justify-center p-6">
    <Card className="max-w-md w-full text-center">
      <CardHeader>
        <CardTitle>תודה! 💌</CardTitle>
        <CardDescription>קיבלנו את הפרטים, מחכים לראותכם!</CardDescription>
      </CardHeader>
      <CardFooter className="justify-center">
        <Link to="/"><Button variant="outline"><ArrowLeft className="w-4 h-4 ml-1"/>חזרה</Button></Link>
      </CardFooter>
    </Card>
  </div>
);

// ---------------------- App Shell ----------------------

const Shell: React.FC = () => {
  return (
    <div dir="rtl" className="min-h-screen bg-[radial-gradient(ellipse_at_top,rgba(255,228,230,0.35),transparent_60%),radial-gradient(ellipse_at_bottom,rgba(254,249,195,0.35),transparent_60%)]">
      <HeaderBar/>
      <Routes>
        <Route path="/" element={<AdminPage/>} />
        <Route path="/rsvp/:token" element={<GuestRsvpPage/>} />
        <Route path="/thanks" element={<ThanksPage/>} />
      </Routes>
      <footer className="py-8 text-center text-xs text-muted-foreground">נוצר עבורך באהבה ♥︎ — אפשר לפרוס ב-Vercel/Netlify</footer>
    </div>
  );
};

export default function App(){
  return (
    <HashRouter>
      <Shell/>
    </HashRouter>
  );
}
