import React, { useState } from 'react';
import { 
    Info, List, Mail, Coffee, Github, Send, 
    Heart, Mic2, Search, BookMarked, PenTool, LayoutGrid, 
    ShieldCheck, Palette, Trophy, Sparkles, Target, Type,
    Smartphone, Moon, Download, Tag, BookOpen,
    Compass, BookmarkCheck, HeartHandshake, GraduationCap, CalendarCheck,
    Star, Clock, Coins
} from 'lucide-react';
import Logo from '../components/Logo';
import { useLanguage } from '../contexts/LanguageContext';

import { showToast, getAppVersion } from '../services/quranService';
import { submitFeedback } from '../services/telemetryService';

const AboutPage: React.FC = () => {
    const { t, language } = useLanguage();
    const [activeTab, setActiveTab] = useState<'about' | 'features' | 'contact'>('about');

    // Contact Form State
    const [category, setCategory] = useState<'bug' | 'suggestion' | 'other'>('suggestion');
    const [subject, setSubject] = useState('');
    const [message, setMessage] = useState('');
    const [contact, setContact] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);

    const buildMailtoLink = () => {
        const email = "aiprojek01@gmail.com";
        const bodyText = contact.trim()
            ? `${message}\n\nContact: ${contact}`
            : message;
        return `mailto:${email}?subject=[${category.toUpperCase()}] ${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}`;
    };

    const handleSendMail = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!subject.trim() || !message.trim()) return;

        setIsSubmitting(true);
        setSubmitError(null);
        try {
            const result = await submitFeedback({
                category,
                subject,
                message,
                contact
            });

            if (!result.ok) {
                const reason = result.message || 'unknown_error';
                setSubmitError(reason);
                showToast(
                    language === 'en'
                        ? `Failed to send feedback (${reason}).`
                        : `Gagal mengirim pesan (${reason}).`,
                    'error'
                );
                return;
            }

            showToast(
                language === 'en'
                    ? 'Thank you! Your feedback has been received.'
                    : 'Terima kasih! Saran/laporan Anda berhasil terkirim.',
                'success'
            );

            setSubject('');
            setMessage('');
            setContact('');
        } catch (err: any) {
            const reason = err?.message || 'network_error';
            setSubmitError(reason);
            showToast(language === 'en' ? 'Failed to submit feedback.' : 'Gagal mengirim saran.', 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const tabs = [
        { id: 'about', label: t('about_tab_about'), icon: Info },
        { id: 'features', label: t('about_tab_features'), icon: List },
        { id: 'contact', label: t('about_tab_contact'), icon: Mail },
    ];

    const featuresList = [
        { title: t('feature_mushaf_title'), desc: t('feature_mushaf_desc'), icon: BookMarked },
        { title: t('feature_mushaf_structure_title'), desc: t('feature_mushaf_structure_desc'), icon: Compass },
        { title: t('feature_sajdah_title'), desc: t('feature_sajdah_desc'), icon: BookmarkCheck },
        { title: t('feature_tajweed_title'), desc: t('feature_tajweed_desc'), icon: Palette },
        { title: t('feature_tajweed_learn_title'), desc: t('feature_tajweed_learn_desc'), icon: GraduationCap },
        { title: t('feature_ayah_topics_title'), desc: t('feature_ayah_topics_desc'), icon: Tag },
        { title: t('feature_mutashabihat_title'), desc: t('feature_mutashabihat_desc'), icon: Sparkles },
        { title: t('feature_verse_action_title'), desc: t('feature_verse_action_desc'), icon: BookOpen },
        { title: t('feature_audio_title'), desc: t('feature_audio_desc'), icon: Mic2 },
        { title: t('feature_trans_title'), desc: t('feature_trans_desc'), icon: BookMarked },
        { title: t('feature_wbw_title'), desc: t('feature_wbw_desc'), icon: Type },
        { title: t('feature_tadabbur_title'), desc: t('feature_tadabbur_desc'), icon: PenTool },
        { title: t('feature_feelings_title'), desc: t('feature_feelings_desc'), icon: Heart },
        { title: t('feature_topics_title'), desc: t('feature_topics_desc'), icon: LayoutGrid },
        { title: t('feature_dua_dhikr_title'), desc: t('feature_dua_dhikr_desc'), icon: HeartHandshake },
        { title: t('feature_names_title'), desc: t('feature_names_desc'), icon: Sparkles },
        { title: t('feature_quiz_title'), desc: t('feature_quiz_desc'), icon: Trophy },
        { title: t('feature_khatam_title'), desc: t('feature_khatam_desc'), icon: Target },
        { title: language === 'en' ? 'Featured Surahs Collection' : 'Koleksi Surat-Surat Pilihan', desc: language === 'en' ? 'Quick access to frequently recited surahs (Al-Kahf, Yasin, Al-Mulk, Ar-Rahman, Al-Waqi\'ah, 3 Qul) with authentic virtues and hadith references.' : 'Akses kilat ke surat-surat utama harian (Al-Kahfi, Yasin, Al-Mulk, Ar-Rahman, Al-Waqi\'ah, 3 Qul) lengkap dengan fadhilah dan dalil shahih.', icon: Star },
        { title: language === 'en' ? 'Interactive Waqaf Marks Guide' : 'Panduan Tanda Waqaf Interaktif', desc: language === 'en' ? 'Master all 9 Quranic stopping, continuation, and breathing marks with authentic examples and interactive quiz.' : 'Pelajari 9 tanda waqaf Al-Qur\'an lengkap dengan kaidah hukum, contoh ayat riil ber-audio, dan kuis pemahaman interaktif.', icon: Compass },
        { title: language === 'en' ? 'Prayer Times & Zakat Calculator' : 'Jadwal Salat & Kalkulator Zakat', desc: language === 'en' ? 'Astronomical offline prayer times with live countdown, GPS, and authentic Zakat calculator (Maal with 85g gold nisab & 1-year haul, and Fitrah).' : 'Jadwal salat otomatis akurat offline (Kemenag RI) dengan hitung mundur adzan, GPS, serta kalkulator zakat syar\'i (Zakat Maal dengan nisab 85g emas & haul 1 tahun, serta Zakat Fitrah).', icon: Clock },
        { title: t('feature_heatmap_title'), desc: t('feature_heatmap_desc'), icon: CalendarCheck },
        { title: t('feature_pwa_title'), desc: t('feature_pwa_desc'), icon: Smartphone },
        { title: t('feature_dark_title'), desc: t('feature_dark_desc'), icon: Moon },
        { title: t('feature_search_title'), desc: t('feature_search_desc'), icon: Search },
    ];

    return (
        <div className="min-h-screen bg-stone-50 dark:bg-slate-900 pb-20 animate-fade-in transition-colors duration-300">
            <div className="max-w-3xl mx-auto px-3 sm:px-4 py-6 sm:py-8 space-y-4 sm:space-y-6">
                
                {/* Header Hero Card */}
                <section className="rounded-[28px] border border-stone-200 dark:border-slate-700 bg-gradient-to-br from-white via-stone-50 to-quran-gold/10 dark:from-slate-800 dark:via-slate-800 dark:to-quran-gold/10 shadow-sm overflow-hidden">
                    <div className="p-5 sm:p-6">
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <p className="text-[11px] uppercase tracking-[0.25em] font-black text-quran-gold">{t('about_info_badge')}</p>
                                <h1 className="mt-2 text-xl sm:text-2xl font-bold text-quran-dark dark:text-white">{t('about_hero_title')}</h1>
                                <p className="mt-2 text-sm text-gray-500 dark:text-gray-400 max-w-lg">
                                    {t('about_hero_desc')}
                                </p>
                            </div>
                            <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-2xl bg-white/80 dark:bg-slate-700/70 text-quran-gold shadow-sm">
                                <Info className="w-5 h-5" />
                            </div>
                        </div>
                    </div>
                </section>

                {/* Tab Navigation */}
                <div className="sticky top-0 z-10 bg-stone-50/95 dark:bg-slate-900/95 backdrop-blur-sm py-2 mb-1 -mx-3 px-3 sm:-mx-4 sm:px-4 border-b border-stone-200/50 dark:border-slate-700/50 transition-colors">
                    <div className="flex overflow-x-auto no-scrollbar gap-2 pb-1 snap-x justify-start sm:justify-center">
                        {tabs.map((tab) => {
                            const Icon = tab.icon;
                            const isActive = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id as any)}
                                    className={`flex-shrink-0 flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all duration-300 border snap-start whitespace-nowrap active:scale-[0.98] ${
                                        isActive 
                                        ? 'bg-quran-dark dark:bg-quran-gold text-white dark:text-quran-dark shadow-md border-quran-dark dark:border-quran-gold' 
                                        : 'bg-white dark:bg-slate-800 text-gray-500 dark:text-gray-400 border-stone-200 dark:border-slate-700 hover:bg-stone-50 dark:hover:bg-slate-700 hover:text-quran-dark dark:hover:text-white'
                                    }`}
                                >
                                    <Icon className="w-4 h-4" />
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* CONTENT AREA */}
                <div className="bg-white dark:bg-slate-800 rounded-2xl border border-stone-200 dark:border-slate-700 shadow-sm min-h-[50vh] overflow-hidden">
                    
                    {/* --- TAB 1: TENTANG --- */}
                    {activeTab === 'about' && (
                        <div className="p-6 sm:p-8 flex flex-col items-center justify-center w-full">
                            <div className="w-24 h-24 bg-quran-gold/10 rounded-3xl flex items-center justify-center mb-6 shadow-lg border border-quran-gold/20">
                                <Logo className="w-14 h-14" />
                            </div>
                            
                            <p className="font-arabic text-3xl text-quran-gold my-2 leading-relaxed">بَصِيرَة</p>
                            <h2 className="text-3xl font-bold text-quran-dark dark:text-gray-100 font-serif mb-1 text-center">Bashirah</h2>
                            <p className="text-sm font-serif italic text-gray-500 dark:text-gray-400 mb-4">{t('app_subtitle')}</p>

                            <div className="bg-stone-50 dark:bg-slate-700 px-3 py-1 rounded-full text-[10px] text-gray-500 dark:text-gray-300 font-mono mb-6 border border-stone-200 dark:border-slate-600">
                                {t('version')} {getAppVersion()}
                            </div>

                            <p className="text-gray-600 dark:text-gray-300 max-w-lg mx-auto leading-relaxed mb-10 font-serif italic text-center text-sm md:text-base">
                                {t('about_desc')}
                            </p>

                            <div className="flex flex-col w-full max-w-md gap-3 mb-10">
                                <a
                                    href="https://github.com/aiprojek/Bashirah/releases"
                                    target="_blank"
                                    rel="noreferrer"
                                    className="w-full flex items-center gap-3 rounded-2xl border border-emerald-500/20 bg-gradient-to-r from-emerald-600 to-emerald-500 px-4 py-3 sm:px-6 sm:py-3.5 text-white shadow-sm transition-all duration-200 hover:from-emerald-700 hover:to-emerald-600 active:scale-[0.99]"
                                >
                                    <span className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl bg-white/16 ring-1 ring-white/20">
                                        <Download className="w-5 h-5" />
                                    </span>
                                    <span className="min-w-0 flex-1 text-left">
                                        <span className="hidden sm:block text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-50/85">
                                            GitHub Releases
                                        </span>
                                        <span className="block text-sm sm:text-base font-bold leading-snug">
                                            {t('about_download_app')}
                                        </span>
                                    </span>
                                    <span className="hidden sm:inline-flex text-xs font-semibold text-emerald-50/85">
                                        APK, Desktop
                                    </span>
                                </a>
                                <a 
                                    href="https://lynk.id/aiprojek/s/bvBJvdA" 
                                    target="_blank" 
                                    rel="noreferrer"
                                    className="w-full flex items-center gap-3 rounded-2xl border border-[#FFDD00]/60 bg-gradient-to-r from-[#FFDD00] to-[#FFE766] px-4 py-3 sm:px-6 sm:py-3.5 text-black shadow-sm transition-all duration-200 hover:from-[#FFD400] hover:to-[#FFE04C] active:scale-[0.99]"
                                >
                                    <span className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl bg-black/8 ring-1 ring-black/10">
                                        <Coffee className="w-5 h-5" />
                                    </span>
                                    <span className="min-w-0 flex-1 text-left">
                                        <span className="hidden sm:block text-[11px] font-semibold uppercase tracking-[0.18em] text-black/55">
                                            Support Bashirah
                                        </span>
                                        <span className="block text-sm sm:text-base font-bold leading-snug">
                                            {t('about_coffee')}
                                        </span>
                                    </span>
                                    <span className="hidden sm:inline-flex text-xs font-semibold text-black/55">
                                        Lynk.id
                                    </span>
                                </a>
                                <div className="grid grid-cols-2 gap-3">
                                    <a 
                                        href="https://github.com/aiprojek/Bashirah" 
                                        target="_blank" 
                                        rel="noreferrer"
                                        className="group flex flex-col items-center justify-center gap-2 rounded-2xl border border-stone-200 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-3 text-sm font-bold text-gray-700 dark:text-gray-100 shadow-sm transition-all duration-200 hover:border-gray-900/20 dark:hover:border-gray-400/30 hover:bg-stone-50 dark:hover:bg-slate-800 sm:flex-row sm:justify-start sm:gap-2.5 sm:px-4"
                                    >
                                        <span className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-gray-900 text-white dark:bg-black ring-1 ring-black/10">
                                            <Github className="w-4 h-4" />
                                        </span>
                                        <span className="min-w-0 text-center sm:text-left">
                                            <span className="block text-sm leading-tight">Github</span>
                                            <span className="mt-0.5 hidden sm:block text-left text-[11px] font-semibold text-gray-400 dark:text-gray-500">
                                                Source code
                                            </span>
                                        </span>
                                    </a>
                                    <a 
                                        href="https://t.me/aiprojek_community/32" 
                                        target="_blank" 
                                        rel="noreferrer"
                                        className="group flex flex-col items-center justify-center gap-2 rounded-2xl border border-sky-200 dark:border-sky-900/60 bg-white dark:bg-slate-900 px-3 py-3 text-sm font-bold text-gray-700 dark:text-gray-100 shadow-sm transition-all duration-200 hover:border-sky-300 dark:hover:border-sky-700 hover:bg-sky-50/40 dark:hover:bg-slate-800 sm:flex-row sm:justify-start sm:gap-2.5 sm:px-4"
                                    >
                                        <span className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-[#0088cc] text-white ring-1 ring-[#0088cc]/20">
                                            <Send className="w-4 h-4" />
                                        </span>
                                        <span className="min-w-0 text-center sm:text-left">
                                            <span className="block text-sm leading-tight">Telegram</span>
                                            <span className="mt-0.5 hidden sm:block text-left text-[11px] font-semibold text-gray-400 dark:text-gray-500">
                                                Community
                                            </span>
                                        </span>
                                    </a>
                                </div>
                            </div>

                            {/* License & Attribution Section */}
                            <div className="w-full max-w-lg border-t border-stone-100 dark:border-slate-700 pt-8 text-center space-y-6">
                                
                                {/* License Info */}
                                <div className="flex flex-col items-center gap-3">
                                    <div className="flex items-center gap-2 text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wide">
                                        <ShieldCheck className="w-4 h-4 text-quran-gold" />
                                        {t('about_license_title')}
                                    </div>
                                    <div className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed max-w-sm mx-auto">
                                        <p className="mb-1">{t('about_license_text')}</p>
                                        <a 
                                            href="https://www.gnu.org/licenses/gpl-3.0.html" 
                                            target="_blank" 
                                            rel="noreferrer" 
                                            className="inline-block px-3 py-1 bg-stone-100 dark:bg-slate-700 rounded-lg text-quran-dark dark:text-quran-gold font-bold hover:bg-stone-200 transition-colors border border-stone-200 dark:border-slate-600"
                                        >
                                            GNU General Public License v3.0 (GPLv3)
                                        </a>
                                    </div>
                                </div>

                                {/* Data Sources */}
                                <div className="flex flex-col items-center gap-3">
                                    <div className="text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wide">
                                        {t('about_source_title')}
                                    </div>
                                    <div className="text-[11px] text-gray-400 dark:text-gray-500 leading-relaxed space-y-2">
                                        <p>
                                            {t('about_source_quran')} <br/>
                                            <a 
                                                href="https://github.com/risan/quran-json" 
                                                target="_blank" 
                                                rel="noreferrer" 
                                                className="text-quran-dark dark:text-quran-gold hover:underline font-medium"
                                            >
                                                Risan/Quran-JSON
                                            </a>
                                        </p>
                                        <p>
                                            {t('about_source_api')} <br/>
                                            <a 
                                                href="https://alquran.cloud/api" 
                                                target="_blank" 
                                                rel="noreferrer" 
                                                className="text-quran-dark dark:text-quran-gold hover:underline font-medium"
                                            >
                                                Al Quran Cloud
                                            </a>
                                        </p>
                                        <p>
                                            {t('about_source_qul')} <br/>
                                            <a
                                                href="https://qul.tarteel.ai/"
                                                target="_blank"
                                                rel="noreferrer"
                                                className="text-quran-dark dark:text-quran-gold hover:underline font-medium"
                                            >
                                                Quranic Universal Library (QUL)
                                            </a>
                                        </p>
                                    </div>
                                </div>
                                
                                <div className="pt-4 border-t border-dashed border-stone-200 dark:border-slate-700 w-2/3 mx-auto">
                                    <p className="text-[10px] text-gray-400 dark:text-gray-600">
                                        {t('about_created_by')} <a href="https://aiprojek01.my.id" target="_blank" rel="noreferrer" className="hover:text-quran-gold transition-colors font-bold">AI Projek</a>
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* --- TAB 2: FITUR --- */}
                    {activeTab === 'features' && (
                        <div className="p-6 sm:p-8">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {featuresList.map((feat, idx) => (
                                    <div key={idx} className="flex items-start gap-4 p-4 rounded-2xl border border-stone-200 dark:border-slate-700 bg-stone-50/50 dark:bg-slate-700/50 hover:border-quran-gold/30 dark:hover:border-quran-gold/30 hover:bg-stone-50 dark:hover:bg-slate-700 transition-all">
                                        <div className="w-10 h-10 rounded-xl bg-quran-gold/10 flex items-center justify-center text-quran-dark dark:text-quran-gold shrink-0 border border-quran-gold/20">
                                            <feat.icon className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <h4 className="font-bold text-gray-800 dark:text-gray-100 text-sm mb-1">{feat.title}</h4>
                                            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">{feat.desc}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* --- TAB 3: PESAN --- */}
                    {activeTab === 'contact' && (
                        <div className="p-6 sm:p-10 flex flex-col items-center">
                            <div className="max-w-lg w-full">
                                <h3 className="text-xl font-bold text-quran-dark dark:text-white font-serif mb-2 text-center">{t('about_contact_title')}</h3>
                                <p className="text-gray-500 dark:text-gray-400 text-sm text-center mb-6">
                                    {t('about_contact_desc')}
                                </p>

                                <form onSubmit={handleSendMail} className="space-y-4">
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-1.5">
                                            {language === 'en' ? 'Category' : 'Kategori Pesan'}
                                        </label>
                                        <select
                                            value={category}
                                            onChange={(e) => setCategory(e.target.value as any)}
                                            className="w-full px-4 py-3 rounded-xl border border-stone-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-gray-800 dark:text-white focus:ring-2 focus:ring-quran-gold/50 focus:border-quran-gold outline-none transition-all text-sm cursor-pointer"
                                        >
                                            <option value="suggestion">💡 {language === 'en' ? 'Feature Suggestion' : 'Saran Fitur'}</option>
                                            <option value="bug">🐛 {language === 'en' ? 'Bug / Error Report' : 'Laporkan Bug / Error'}</option>
                                            <option value="other">💬 {language === 'en' ? 'Other Inquiry' : 'Lainnya'}</option>
                                        </select>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-1">{t('about_form_subject')}</label>
                                        <input 
                                            type="text" 
                                            className="w-full px-4 py-3 rounded-xl border border-stone-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-gray-800 dark:text-white focus:ring-2 focus:ring-quran-gold/50 focus:border-quran-gold outline-none transition-all text-sm"
                                            placeholder={t('about_form_placeholder_subject')}
                                            value={subject}
                                            onChange={(e) => setSubject(e.target.value)}
                                            required
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-1">
                                            {language === 'en' ? 'Contact / Email (Optional)' : 'Kontak / Email (Opsional)'}
                                        </label>
                                        <input 
                                            type="text" 
                                            className="w-full px-4 py-3 rounded-xl border border-stone-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-gray-800 dark:text-white focus:ring-2 focus:ring-quran-gold/50 focus:border-quran-gold outline-none transition-all text-sm"
                                            placeholder={language === 'en' ? 'e.g. email@example.com or WhatsApp' : 'cth: email@example.com atau No. WhatsApp'}
                                            value={contact}
                                            onChange={(e) => setContact(e.target.value)}
                                        />
                                    </div>

                                    <div>
                                        <div className="flex items-center justify-between mb-1">
                                            <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase">{t('about_form_message')}</label>
                                            <span className={`text-[10px] font-mono ${message.length > 1500 ? 'text-rose-500 font-bold' : 'text-gray-400'}`}>
                                                {message.length}/1500 {language === 'en' ? 'chars' : 'karakter'}
                                            </span>
                                        </div>
                                        <textarea 
                                            className="w-full px-4 py-3 rounded-xl border border-stone-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-gray-800 dark:text-white focus:ring-2 focus:ring-quran-gold/50 focus:border-quran-gold outline-none transition-all min-h-[150px] resize-none text-sm"
                                            placeholder={t('about_form_placeholder_message')}
                                            value={message}
                                            maxLength={1500}
                                            onChange={(e) => setMessage(e.target.value)}
                                            required
                                        ></textarea>
                                    </div>
                                    <button 
                                        type="submit"
                                        disabled={isSubmitting}
                                        className="w-full py-3.5 bg-quran-dark dark:bg-quran-gold text-white dark:text-quran-dark rounded-xl font-bold hover:bg-quran-dark/90 dark:hover:bg-quran-gold/90 transition-all flex items-center justify-center gap-2 shadow-lg active:scale-95 transform disabled:opacity-50 cursor-pointer"
                                    >
                                        {isSubmitting ? (
                                            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                        ) : (
                                            <Send className="w-4 h-4" />
                                        )}
                                        <span>{language === 'en' ? 'Submit Feedback' : 'Kirim Saran & Laporan Bug'}</span>
                                    </button>
                                </form>

                                {submitError && (
                                    <div className="mt-4 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 p-3.5 text-xs text-rose-700 dark:text-rose-300 space-y-2">
                                        <p className="font-bold">
                                            {language === 'en'
                                                ? `Unable to send directly to server (${submitError}).`
                                                : `Gagal mengirim ke server (${submitError}).`}
                                        </p>
                                        <p className="text-rose-600/90 dark:text-rose-300/80">
                                            {language === 'en'
                                                ? 'Check your internet connection or send your message manually via email:'
                                                : 'Pastikan koneksi internet aktif, atau kirim secara manual melalui email:'}
                                        </p>
                                        <a
                                            href={buildMailtoLink()}
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white hover:bg-rose-700 transition-colors"
                                        >
                                            <Mail className="w-3.5 h-3.5" />
                                            {language === 'en' ? 'Open Email Client' : 'Buka Aplikasi Email'}
                                        </a>
                                    </div>
                                )}
                                
                                <div className="mt-8 pt-8 border-t border-stone-100 dark:border-slate-700 text-center">
                                    <p className="text-xs text-gray-400 mb-2">{t('about_or_manual')}</p>
                                    <a
                                        href="mailto:aiprojek01@gmail.com"
                                        className="flex items-center justify-center gap-2 text-sm font-bold text-quran-dark dark:text-gray-200 bg-stone-50 dark:bg-slate-700 py-2 rounded-lg hover:bg-stone-100 dark:hover:bg-slate-600 transition-colors select-all"
                                    >
                                        <Mail className="w-4 h-4" /> aiprojek01@gmail.com
                                    </a>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default AboutPage;
