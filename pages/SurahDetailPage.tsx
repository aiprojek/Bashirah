
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { Virtuoso, VirtuosoHandle } from 'react-virtuoso';
import VerseItem from '../components/VerseItem';
import Loading from '../components/Loading';
import NoteEditorModal from '../components/NoteEditorModal';
import WordDetailModal from '../components/WordDetailModal';
import SurahInfoModal from '../components/SurahInfoModal';
import QuickJumpModal from '../components/QuickJumpModal';
import FontSettingsModal from '../components/FontSettingsModal';
import ShareVerseModal from '../components/ShareVerseModal';
import MemorizationSettingsModal from '../components/MemorizationSettingsModal';
import MushafView from '../components/MushafView';
import MushafTextView from '../components/MushafTextView';
import ConfirmationModal from '../components/ConfirmationModal';
import MatchingAyahModal from '../components/MatchingAyahModal';
import AyahThemeTopicModal from '../components/AyahThemeTopicModal';
import BackToTopFAB from '../components/BackToTopFAB';
import * as DB from '../services/db';
import { getSurahDetail, getSurahStartPage, getSurahInfo, getAllSurahs, showToast, getPageForVerse, getPageStartLocal } from '../services/quranService';
import * as StorageService from '../services/storageService';
import { Surah, SurahDetail, Word, MemorizationLevel, SurahInfo, Verse } from '../types';
import { BookOpen, ChevronRight, ScrollText, Eye, EyeOff, BrainCircuit, ChevronDown, Type, Info, ChevronLeft, Compass, X, MoreVertical, Palette, ArrowUp } from 'lucide-react';
import { useAudio } from '../contexts/AudioContext';
import { useLanguage } from '../contexts/LanguageContext';
import { ArabicFontId, DEFAULT_ARABIC_FONT_ID, getArabicFontOption } from '../constants/quranFonts';
import { getQcfSurahNameGlyphCandidate } from '../constants/qcfGlyphs';

interface DetailPageProps {
  translationId?: string;
  tafsirId?: string;
  showTranslation: boolean;
  showTafsir: boolean;
  showWordByWord: boolean;
  showTajweed: boolean;
  onToggleTajweed?: (val: boolean) => void;
}

const EDGE_SWIPE_ZONE_PX = 32;

const SurahDetailPage: React.FC<DetailPageProps> = ({ 
    translationId, 
    tafsirId, 
    showTranslation, 
    showTafsir, 
    showWordByWord,
    showTajweed,
    onToggleTajweed
}) => {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { language, t } = useLanguage();
  
  const [surah, setSurah] = useState<SurahDetail | null>(null);
  const [allSurahs, setAllSurahs] = useState<Surah[]>([]); 
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'list' | 'mushaf' | 'mushaf-text'>('list'); 
  const [mushafTextStartPage, setMushafTextStartPage] = useState<number | null>(null);
  const [showMushafModeModal, setShowMushafModeModal] = useState(false);
  const [defaultMushafMode, setDefaultMushafMode] = useState<'text' | 'image'>('text');
  
  const [currentVisiblePage, setCurrentVisiblePage] = useState<number>(1);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [surahInfo, setSurahInfo] = useState<SurahInfo | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [showQuickJump, setShowQuickJump] = useState(false);
  
  const [isMemMode, setIsMemMode] = useState(false);
  const [memLevel, setMemLevel] = useState<MemorizationLevel>('normal');
  const [hideTranslation, setHideTranslation] = useState(true);
  const [showMemModal, setShowMemModal] = useState(false); 

  const [showFontSettings, setShowFontSettings] = useState(false);
  const [arabicFontSize, setArabicFontSize] = useState(30);
  const [translationFontSize, setTranslationFontSize] = useState(16);
  const [arabicFontFamily, setArabicFontFamily] = useState<ArabicFontId>(DEFAULT_ARABIC_FONT_ID);
  
  const [lastReadVerse, setLastReadVerse] = useState<number | null>(null);
  const [bookmarkedVerses, setBookmarkedVerses] = useState<number[]>([]);
  const [versesWithNotes, setVersesWithNotes] = useState<number[]>([]);

  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
  const [editingVerseId, setEditingVerseId] = useState<number | null>(null);
  const [currentNoteText, setCurrentNoteText] = useState('');
  
  const [selectedWord, setSelectedWord] = useState<{ word: Word; verseId: number } | null>(null);
  const [shareData, setShareData] = useState<{surahName: string, verse: Verse} | null>(null);
  const [showKhatamConfirm, setShowKhatamConfirm] = useState(false);
  const [pendingKhatamVerse, setPendingKhatamVerse] = useState<{id: number, page: number} | null>(null);
  const [matchingAyahModalVerse, setMatchingAyahModalVerse] = useState<number | null>(null);
  const [selectedVerseForAction, setSelectedVerseForAction] = useState<Verse | null>(null);
  const [mobileNavVisible, setMobileNavVisible] = useState(true);
  const [showMobileHeaderMenu, setShowMobileHeaderMenu] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const { 
    currentSurah: audioSurah, 
    currentVerse: audioVerse, 
    playVerse, 
    stop, 
    repeatSettings, 
    setRepeatSettings,
    selectSurah,
    currentSurah
  } = useAudio();

  useEffect(() => {
    if (viewMode === 'list' && surah && audioSurah && audioSurah !== surah.id) {
      navigate(`/surah/${audioSurah}`);
    }
  }, [audioSurah, viewMode, surah]);

  const virtuosoRef = useRef<VirtuosoHandle>(null);
  const listSwipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const prevViewModeRef = useRef<'list' | 'mushaf' | 'mushaf-text'>(viewMode);
  const stopRef = useRef(stop);
  const lastListScrollTopRef = useRef(0);
  const mobileNavVisibleRef = useRef(true);
  const lastAutoSavedVerseRef = useRef<number | null>(null);
  const autoSaveScrollTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Auto-save verse while user scrolls through the list (debounced)
  const handleRangeChanged = (range: { startIndex: number; endIndex: number }) => {
    if (!surah || !surah.verses || !surah.verses[range.startIndex]) return;
    const verse = surah.verses[range.startIndex];
    
    // Sync current visible page
    if (verse.page_number && verse.page_number !== currentVisiblePage) {
      setCurrentVisiblePage(verse.page_number);
    }

    if (lastAutoSavedVerseRef.current === verse.id) return;

    if (autoSaveScrollTimerRef.current) {
      clearTimeout(autoSaveScrollTimerRef.current);
    }

    autoSaveScrollTimerRef.current = setTimeout(() => {
      lastAutoSavedVerseRef.current = verse.id;
      StorageService.saveAutoLastRead(
        surah.id,
        surah.transliteration,
        verse.id,
        verse.page_number
      );
    }, 900);
  };

  // Auto-save verse when audio reciter plays a verse
  useEffect(() => {
    if (surah && audioSurah === surah.id && audioVerse) {
      const verseObj = surah.verses.find(v => v.id === audioVerse);
      if (verseObj) {
        lastAutoSavedVerseRef.current = verseObj.id;
        StorageService.saveAutoLastRead(
          surah.id,
          surah.transliteration,
          verseObj.id,
          verseObj.page_number
        );
      }
    }
  }, [audioSurah, audioVerse, surah]);

  // Auto-save initial verse on surah open
  useEffect(() => {
    if (surah && surah.verses && surah.verses.length > 0) {
      let targetVerseId = 1;
      if (location.hash && location.hash.startsWith('#verse-')) {
        const parsed = parseInt(location.hash.replace('#verse-', ''));
        if (!isNaN(parsed)) targetVerseId = parsed;
      }
      const initialVerse = surah.verses.find(v => v.id === targetVerseId) || surah.verses[0];
      const timer = setTimeout(() => {
        lastAutoSavedVerseRef.current = initialVerse.id;
        StorageService.saveAutoLastRead(
          surah.id,
          surah.transliteration,
          initialVerse.id,
          initialVerse.page_number
        );
      }, 1200);
      return () => clearTimeout(timer);
    }
  }, [surah?.id]);

  useEffect(() => {
      stopRef.current = stop;
  }, [stop]);

  useEffect(() => {
      mobileNavVisibleRef.current = mobileNavVisible;
  }, [mobileNavVisible]);

  useEffect(() => {
      getAllSurahs(language).then(setAllSurahs);
  }, [language]);

  useEffect(() => {
      const prev = prevViewModeRef.current;
      if ((prev === 'mushaf' || prev === 'mushaf-text') && viewMode === 'list') {
          stop();
      }
      prevViewModeRef.current = viewMode;
  }, [viewMode, stop]);

  useEffect(() => {
      if (viewMode === 'mushaf' || viewMode === 'mushaf-text') {
          setShowMushafModeModal(false);
          setShowMobileHeaderMenu(false);
      }
  }, [viewMode]);

  useEffect(() => {
      if (showQuickJump || showFontSettings || showMemModal || showMushafModeModal) {
          setShowMobileHeaderMenu(false);
      }
  }, [showQuickJump, showFontSettings, showMemModal, showMushafModeModal]);

  const prevSurah = useMemo(() => (!surah || !allSurahs.length) ? null : allSurahs.find(s => s.id === surah.id - 1), [surah, allSurahs]);
  const nextSurah = useMemo(() => (!surah || !allSurahs.length) ? null : allSurahs.find(s => s.id === surah.id + 1), [surah, allSurahs]);

  useEffect(() => {
      const handleKeydown = (event: KeyboardEvent) => {
          if (viewMode !== 'list' || window.innerWidth < 768) return;
          const target = event.target as HTMLElement | null;
          const tagName = target?.tagName?.toLowerCase();
          const isTypingTarget = !!target && (
              target.isContentEditable ||
              tagName === 'input' ||
              tagName === 'textarea' ||
              tagName === 'select' ||
              tagName === 'button'
          );
          if (isTypingTarget) return;

          if (event.key === 'ArrowLeft' && nextSurah) {
              event.preventDefault();
              handleNavigateSurah(nextSurah.id);
          } else if (event.key === 'ArrowRight' && prevSurah) {
              event.preventDefault();
              handleNavigateSurah(prevSurah.id);
          }
      };

      window.addEventListener('keydown', handleKeydown);
      return () => window.removeEventListener('keydown', handleKeydown);
  }, [viewMode, prevSurah, nextSurah]);

  useEffect(() => {
      return () => {
          stopRef.current();
      };
  }, []);

  useEffect(() => {
      if (viewMode === 'mushaf-text' && !mushafTextStartPage && surah) {
          setMushafTextStartPage(getSurahStartPage(surah.id));
      }
  }, [viewMode, mushafTextStartPage, surah]);

  useEffect(() => {
      const loadDefaultMode = async () => {
          const mode = await StorageService.getDefaultMushafMode();
          setDefaultMushafMode(mode);
      };
      loadDefaultMode();
      const onStorageUpdate = () => loadDefaultMode();
      window.addEventListener('storage-update', onStorageUpdate);
      return () => window.removeEventListener('storage-update', onStorageUpdate);
  }, []);

  useEffect(() => {
      const loadDisplaySettings = async () => {
          const [savedArabicSize, savedTranslationSize, savedArabicFamily] = await Promise.all([
              StorageService.getArabicFontSize(),
              StorageService.getTranslationFontSize(),
              StorageService.getArabicFontFamily(),
          ]);
          setArabicFontSize(savedArabicSize);
          setTranslationFontSize(savedTranslationSize);
          setArabicFontFamily(savedArabicFamily);
          StorageService.applyArabicFontFamily(savedArabicFamily);
      };
      loadDisplaySettings();
      const onStorageUpdate = () => loadDisplaySettings();
      window.addEventListener('storage-update', onStorageUpdate);
      return () => window.removeEventListener('storage-update', onStorageUpdate);
  }, []);

  useEffect(() => {
    const loadStorageData = async () => {
      if(id) {
          const surahIdInt = parseInt(id);
          const lr = await StorageService.getLastRead();
          if (lr && lr.surahId === surahIdInt) {
              setLastReadVerse(lr.verseId);
          } else {
              setLastReadVerse(null);
          }
          const bms = await StorageService.getBookmarks();
          setBookmarkedVerses(bms.filter(b => b.surahId === surahIdInt).map(b => b.verseId));
          const notes = await StorageService.getNotes();
          setVersesWithNotes(notes.filter(n => n.surahId === surahIdInt).map(n => n.verseId));
      }
    };
    loadStorageData();
    const handleStorageUpdate = () => loadStorageData();
    window.addEventListener('storage-update', handleStorageUpdate);
    return () => window.removeEventListener('storage-update', handleStorageUpdate);
  }, [id]);

  useEffect(() => {
    const fetchDetail = async () => {
      if (!id) return;
      setLoading(true);
      try {
        const activeTranslation = showTranslation ? translationId : undefined;
        const activeTafsir = showTafsir ? tafsirId : undefined;
        
        // Pass useTajweed, showTranslation, showTafsir params
        const data = await getSurahDetail(
            parseInt(id), 
            language, 
            activeTranslation, 
            activeTafsir, 
            showWordByWord, 
            showTajweed, 
            showTranslation, 
            showTafsir
        );
        setSurah(data);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    fetchDetail();
  }, [id, language, translationId, tafsirId, showTranslation, showTafsir, showWordByWord, showTajweed]);

  useEffect(() => {
    if (id) {
      const sId = parseInt(id, 10);
      const surahStartPage = getSurahStartPage(sId);
      if (viewMode === 'list') {
        setMushafTextStartPage(surahStartPage);
        setCurrentVisiblePage(surahStartPage);
      }
    }
    
    // Reset scroll to top when surah changes, unless there is a hash
    if (!location.hash) {
      virtuosoRef.current?.scrollToIndex({ index: 0, align: 'start' });
    }
  }, [id, viewMode]);

  // Scroll Handling for Virtualized List
  useEffect(() => {
      if (!loading && surah && viewMode === 'list') {
          // If audio is playing in this surah, scroll to that verse
          if (audioSurah === surah.id && audioVerse) {
              // verse ID is 1-based, index is 0-based
              virtuosoRef.current?.scrollToIndex({ index: audioVerse - 1, align: 'center', behavior: 'smooth' });
          } 
          // Else if URL hash present (e.g. from search click or bookmark)
          else if (location.hash) {
              const verseId = parseInt(location.hash.replace('#verse-', ''));
              if (!isNaN(verseId)) {
                  // Slight delay to ensure list is rendered
                  setTimeout(() => {
                      virtuosoRef.current?.scrollToIndex({ index: verseId - 1, align: 'center' });
                  }, 200);
              }
          }
      } 
  }, [loading, surah, location, audioVerse, audioSurah, viewMode]);
  const handleNavigateSurah = (targetId: number) => navigate(`/surah/${targetId}`);
  const handleQuickJump = (surahId: number, verseId: number) => { navigate(`/surah/${surahId}#verse-${verseId}`); };
  const handleQuickJumpMushafText = async (surahId: number, verseId: number) => {
      const page = await getPageForVerse(surahId, verseId);
      setMushafTextStartPage(page);
      setCurrentVisiblePage(page);
      if (surahId !== surah?.id) {
          navigate(`/surah/${surahId}#verse-${verseId}`);
      }
  };
  const closeMushafMode = () => {
      const activePage = currentVisiblePage || mushafTextStartPage || (surah ? getSurahStartPage(surah.id) : 1);
      const { surahId, verseId } = getPageStartLocal(activePage);
      setViewMode('list');
      if (surah && surah.id !== surahId) {
          navigate(`/surah/${surahId}#verse-${verseId}`);
      }
  };

  const handleMushafTextPageChange = useCallback((page: number) => {
      setMushafTextStartPage(page);
      setCurrentVisiblePage(page);
  }, []);

  const openMushafMode = (mode: 'mushaf' | 'mushaf-text', pageOverride?: number) => {
      if (mode === 'mushaf-text') {
          setMushafTextStartPage(pageOverride || currentVisiblePage || mushafTextStartPage || getSurahStartPage(surah?.id || 1));
      }
      setViewMode(mode);
      setShowMushafModeModal(false);
  };

  const handleListTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
      if (viewMode !== 'list') return;
      const t = e.touches[0];
      listSwipeStartRef.current = { x: t.clientX, y: t.clientY };
  };
  const handleListTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
      if (viewMode !== 'list') return;
      if (showInfoModal || showQuickJump || showMemModal || isNoteModalOpen || showFontSettings || !!selectedWord || !!shareData) return;
      if (!listSwipeStartRef.current) return;

      const start = listSwipeStartRef.current;
      const end = e.changedTouches[0];
      const deltaX = start.x - end.clientX;
      const deltaY = Math.abs(start.y - end.clientY);
      const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 0;
      const fromLeftEdge = start.x <= EDGE_SWIPE_ZONE_PX;
      const fromRightEdge = start.x >= (viewportWidth - EDGE_SWIPE_ZONE_PX);
      listSwipeStartRef.current = null;

      // Horizontal-first swipe gesture for quick surah navigation.
      if (Math.abs(deltaX) > 70 && Math.abs(deltaX) > deltaY * 1.25) {
          // RTL: Swipe Left -> Next (higher ID), Swipe Right -> Prev (lower ID)
          if (deltaX > 0 && fromRightEdge && nextSurah) handleNavigateSurah(nextSurah.id);
          if (deltaX < 0 && fromLeftEdge && prevSurah) handleNavigateSurah(prevSurah.id);
      }
  };
  const handleToggleBookmark = async (verseId: number) => {
      if(!surah) return;
      const isAdded = await StorageService.toggleBookmark(surah.id, surah.transliteration, verseId);
      if (isAdded) setBookmarkedVerses(prev => [...prev, verseId]);
      else setBookmarkedVerses(prev => prev.filter(v => v !== verseId));
  };
  const handleSetLastRead = async (verseId: number) => {
      if(!surah) return;
      const verseObj = surah.verses.find(v => v.id === verseId);
      const pageNum = verseObj ? verseObj.page_number : undefined;
      await StorageService.setLastRead(surah.id, surah.transliteration, verseId, pageNum);
      setLastReadVerse(verseId);
      showToast(language === 'en' ? `Marked ${surah.transliteration}:${verseId} as last read.` : `Ditandai: ${surah.transliteration} ayat ${verseId} sebagai tanda baca terakhir.`, 'success');
  };
  const handleUpdateKhatam = (verseId: number) => {
      if(!surah) return;
      const verseObj = surah.verses.find(v => v.id === verseId);
      const pageNum = verseObj ? verseObj.page_number : undefined;
      if (pageNum) {
          setPendingKhatamVerse({ id: verseId, page: pageNum });
          setShowKhatamConfirm(true);
      } else { 
          showToast(language === 'en' ? "Failed to load page data." : "Gagal memuat data halaman.", "error");
      }
  };

  const performKhatamUpdate = async () => {
      if (!surah || !pendingKhatamVerse) return;
      try {
          await StorageService.updateKhatamProgress(pendingKhatamVerse.page);
          showToast(language === 'en' ? `Khatam target updated to page ${pendingKhatamVerse.page} (Surah ${surah.transliteration}, Verse ${pendingKhatamVerse.id}).` : `Target Khatam diperbarui ke halaman ${pendingKhatamVerse.page} (Surat ${surah.transliteration} Ayat ${pendingKhatamVerse.id}).`, "success");
      } catch (e) {
          showToast(language === 'en' ? "Failed to update khatam progress." : "Gagal memperbarui progres khatam.", "error");
      } finally {
          setShowKhatamConfirm(false);
          setPendingKhatamVerse(null);
      }
  };
  const handleTakeNote = async (verseId: number) => {
      if(!surah) return;
      setEditingVerseId(verseId);
      const existingNote = await StorageService.getNoteForVerse(surah.id, verseId);
      setCurrentNoteText(existingNote ? existingNote.text : '');
      setIsNoteModalOpen(true);
  };
  const handleSaveNote = async (text: string) => {
      if(!surah || editingVerseId === null) return;
      await StorageService.saveNote(surah.id, surah.transliteration, editingVerseId, text);
      if (text.trim() === '') setVersesWithNotes(prev => prev.filter(v => v !== editingVerseId));
      else setVersesWithNotes(prev => [...prev, editingVerseId]); 
  };
  const handleShareVerse = (verse: Verse, surahName: string) => setShareData({ surahName, verse });
  
  const handleOpenInfo = async (forceDownload: boolean = false) => {
      if (!surah) return;
      setShowInfoModal(true);
      
      setLoadingInfo(true);
      const info = await getSurahInfo(surah.id, language, forceDownload);
      setSurahInfo(info);
      setLoadingInfo(false);
  };

  const getMemLevelLabel = (lvl: MemorizationLevel) => {
      switch(lvl) {
          case 'normal': return 'Blur';
          case 'first-last': return 'Awal-Akhir';
          case 'ghost': return 'Samar';
          case 'random': return 'Acak';
          default: return 'Hafalan';
      }
  };

  const virtuosoScroller = useMemo(
      () =>
          React.forwardRef<HTMLDivElement, React.ComponentPropsWithoutRef<'div'>>((props, ref) => (
              <div
                  {...props}
                  ref={ref}
                  onScroll={(event) => {
                      props.onScroll?.(event);
                      const target = event.currentTarget;
                      const nextTop = target.scrollTop;
                      const delta = nextTop - lastListScrollTopRef.current;

                      if (window.innerWidth < 640) {
                          if (nextTop < 24) {
                              if (!mobileNavVisibleRef.current) setMobileNavVisible(true);
                          } else if (delta > 12) {
                              if (mobileNavVisibleRef.current) setMobileNavVisible(false);
                          } else if (delta < -12) {
                              if (!mobileNavVisibleRef.current) setMobileNavVisible(true);
                          }
                      }

                      setShowBackToTop(nextTop > 320);
                      lastListScrollTopRef.current = nextTop;
                  }}
              />
          )),
      []
  );

  const handleScrollToTop = () => {
      virtuosoRef.current?.scrollToIndex({ index: 0, align: 'start', behavior: 'smooth' });
  };

  if (loading) return <Loading />;
  if (!surah) return <div className="text-center py-20 text-gray-500 dark:text-gray-400">{t('no_surah_found')}</div>;

  if (viewMode === 'mushaf') {
      const startPage = currentVisiblePage || getSurahStartPage(surah.id);
      return (
          <div className="flex flex-col h-[calc(100vh-64px)] overflow-hidden bg-white dark:bg-slate-900">
              <div className="flex-1 relative overflow-hidden">
                  <MushafView
                    startPage={startPage}
                    translationId={translationId || 'id.indonesian'}
                    showTranslation={showTranslation}
                    language={language}
                    onClose={closeMushafMode}
                    onSwitchToText={(page) => openMushafMode('mushaf-text', page)}
                    onOpenQuickJump={() => setShowQuickJump(true)}
                    onPageChange={(page) => setCurrentVisiblePage(page)}
                  />
              </div>
               <QuickJumpModal isOpen={showQuickJump} onClose={() => setShowQuickJump(false)} surahs={allSurahs} currentSurahId={surah.id} onNavigate={handleQuickJump} />
          </div>
      );
  }

  if (viewMode === 'mushaf-text') {
      const startPage = mushafTextStartPage || currentVisiblePage || getSurahStartPage(surah.id);
      return (
          <div className="flex flex-col h-[calc(100vh-64px)] overflow-hidden bg-white dark:bg-slate-900">
              <MushafTextView
                startPage={startPage}
                translationId={translationId || 'id.indonesian'}
                showTranslation={showTranslation}
                showTajweed={showTajweed}
                tafsirId={tafsirId}
                onClose={closeMushafMode}
                onSwitchToImage={() => openMushafMode('mushaf')}
                onOpenQuickJump={() => setShowQuickJump(true)}
                onOpenFontSettings={() => setShowFontSettings(true)}
                onOpenMemorization={() => setShowMemModal(true)}
                isMemMode={isMemMode}
                memLevel={memLevel}
                memLevelLabel={getMemLevelLabel(memLevel)}
                arabicFontSize={arabicFontSize}
                translationFontSize={translationFontSize}
                arabicFontFamily={arabicFontFamily}
                hideTranslation={hideTranslation}
                onPageChange={handleMushafTextPageChange}
              />
              <QuickJumpModal isOpen={showQuickJump} onClose={() => setShowQuickJump(false)} surahs={allSurahs} currentSurahId={surah.id} onNavigate={handleQuickJumpMushafText} />
              <FontSettingsModal
                isOpen={showFontSettings}
                onClose={() => setShowFontSettings(false)}
                arabicFontFamily={arabicFontFamily}
                onArabicFontFamilyChange={(fontId) => {
                    setArabicFontFamily(fontId);
                    StorageService.setArabicFontFamily(fontId);
                }}
                arabicFontSize={arabicFontSize}
                onArabicFontSizeChange={(size) => {
                    setArabicFontSize(size);
                    StorageService.setArabicFontSize(size);
                }}
                translationFontSize={translationFontSize}
                onTranslationFontSizeChange={(size) => {
                    setTranslationFontSize(size);
                    StorageService.setTranslationFontSize(size);
                }}
              />
              <MemorizationSettingsModal 
                isOpen={showMemModal} 
                onClose={() => setShowMemModal(false)} 
                level={memLevel} 
                onLevelChange={setMemLevel} 
                isActive={isMemMode} 
                onToggleActive={setIsMemMode}
                repeatSettings={repeatSettings}
                onRepeatSettingsChange={setRepeatSettings}
                currentTotalVerses={surah?.total_verses || 1}
              />
          </div>
      );
  }

  // --- VIRTUALIZED RENDER COMPONENTS ---
  const VirtualizedHeader = () => (
    <div className="pt-4 sm:pt-2 px-4 sm:px-6 lg:px-8 pb-3">
        {/* Surah Banner */}
        <div className="relative mb-4 overflow-hidden rounded-2xl bg-gradient-to-br from-quran-dark to-[#142924] px-5 py-5 sm:px-7 sm:py-6 text-white shadow-lg">
            <div className="absolute inset-0 opacity-10 bg-[url('https://www.transparenttextures.com/patterns/arabesque.png')]"></div>
            <button onClick={() => handleOpenInfo()} className="absolute top-3 right-3 p-2 bg-white/10 rounded-full hover:bg-white/20 transition-colors z-20 group" title="Info & Asbabun Nuzul"><Info className="w-4 h-4 text-white" /></button>
            <div className="relative z-10 text-center">
                {surah && getQcfSurahNameGlyphCandidate(surah.id) && (
                    <div
                        className="mx-auto mb-2 leading-none text-[28px] sm:text-[40px] md:text-[48px]"
                        style={{ fontFamily: '"Surah Names", serif', filter: 'brightness(0) invert(1)' }}
                        aria-hidden="true"
                    >
                        {getQcfSurahNameGlyphCandidate(surah.id)}
                    </div>
                )}
                {!getQcfSurahNameGlyphCandidate(surah.id) && (
                    <p className="font-surah-name text-3xl sm:text-4xl text-white/95 mb-2 leading-tight" style={{ fontFamily: 'var(--quran-surah-name-font)' }}>
                        {surah?.name}
                    </p>
                )}
                <h2 className={`${getQcfSurahNameGlyphCandidate(surah.id) ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'} font-bold font-serif mb-1`}>
                    {surah?.transliteration}
                </h2>
                <p className="text-quran-gold text-sm sm:text-base mb-4 italic">{surah?.translation}</p>
                <div className="flex flex-wrap justify-center items-center gap-x-3 gap-y-1 text-[11px] sm:text-xs text-white/70 font-sans tracking-[0.16em] uppercase">
                    <span>{surah?.type}</span>
                    <span className="hidden sm:inline w-1 h-1 rounded-full bg-quran-gold"></span>
                    <span>{surah?.total_verses} {t('verses')}</span>
                </div>
                {surah.id !== 1 && surah.id !== 9 && (
                    <div className="mt-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3.5 sm:px-5 sm:py-4 text-center backdrop-blur-[2px]">
                        <p className="font-arabic text-[26px] sm:text-[32px] md:text-[34px] leading-relaxed text-white/95 text-center" style={{ fontFamily: getArabicFontOption(arabicFontFamily).family }}>
                            بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                        </p>
                    </div>
                )}
            </div>
        </div>
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto h-full flex flex-col" onTouchStart={handleListTouchStart} onTouchEnd={handleListTouchEnd}>
      <div className="sm:hidden sticky top-0 z-20 px-4 pt-2 pb-3 bg-stone-50/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-stone-200/70 dark:border-slate-700/70">
        <div className="rounded-2xl border border-stone-200/80 dark:border-slate-700 bg-white/92 dark:bg-slate-800/92 p-3 shadow-sm">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowMushafModeModal(true)}
              className="flex min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-quran-dark to-[#23453e] px-3 py-3 text-sm font-bold text-white shadow-sm"
            >
              <BookOpen className="h-4 w-4 text-quran-gold" />
              <span>Mushaf</span>
            </button>
            <div className="relative">
              <button
                onClick={() => setShowMobileHeaderMenu(prev => !prev)}
                className="inline-flex items-center justify-center rounded-xl border border-stone-200 dark:border-slate-600 bg-stone-50 dark:bg-slate-700/80 px-3 py-3 text-stone-600 dark:text-gray-200"
                title="Opsi"
              >
                <MoreVertical className="h-4 w-4" />
              </button>
              {showMobileHeaderMenu && (
                <div className="absolute right-0 mt-2 w-52 overflow-hidden rounded-xl border border-stone-200 dark:border-slate-600 bg-white dark:bg-slate-800 shadow-xl">
                  <button
                    onClick={() => { setShowMemModal(true); setShowMobileHeaderMenu(false); }}
                    className="flex w-full items-center gap-2 px-3 py-3 text-left text-sm text-stone-700 dark:text-gray-200 hover:bg-stone-50 dark:hover:bg-slate-700"
                  >
                    <BrainCircuit className="h-4 w-4" /> Hafalan
                  </button>
                  {isMemMode && (
                    <button
                      onClick={() => { setHideTranslation(!hideTranslation); setShowMobileHeaderMenu(false); }}
                      className="flex w-full items-center gap-2 px-3 py-3 text-left text-sm text-stone-700 dark:text-gray-200 hover:bg-stone-50 dark:hover:bg-slate-700"
                    >
                      {hideTranslation ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      {hideTranslation ? 'Tampilkan Terjemahan' : 'Sembunyikan Terjemahan'}
                    </button>
                  )}
                  {onToggleTajweed && (
                    <button
                      onClick={() => { onToggleTajweed(!showTajweed); setShowMobileHeaderMenu(false); }}
                      className="flex w-full items-center justify-between px-3 py-3 text-left text-sm text-stone-700 dark:text-gray-200 hover:bg-stone-50 dark:hover:bg-slate-700"
                    >
                      <span className="flex items-center gap-2">
                        <Palette className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        <span>Warna Tajwid</span>
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${showTajweed ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-stone-200 dark:bg-slate-600 text-stone-500'}`}>
                        {showTajweed ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  )}
                  <button
                    onClick={() => { setShowFontSettings(true); setShowMobileHeaderMenu(false); }}
                    className="flex w-full items-center gap-2 px-3 py-3 text-left text-sm text-stone-700 dark:text-gray-200 hover:bg-stone-50 dark:hover:bg-slate-700"
                  >
                    <Type className="h-4 w-4" /> Tampilan Font
                  </button>
                  <button
                    onClick={() => { setShowQuickJump(true); setShowMobileHeaderMenu(false); }}
                    className="flex w-full items-center gap-2 px-3 py-3 text-left text-sm text-stone-700 dark:text-gray-200 hover:bg-stone-50 dark:hover:bg-slate-700"
                  >
                    <Compass className="h-4 w-4" /> {t('quick_jump')}
                  </button>
                </div>
              )}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {isMemMode && (
              <span className="inline-flex items-center gap-1 rounded-full bg-quran-dark/8 px-3 py-1.5 text-[11px] font-bold text-quran-dark dark:bg-quran-gold/10 dark:text-quran-gold">
                <BrainCircuit className="h-3.5 w-3.5" />
                {getMemLevelLabel(memLevel)}
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 dark:bg-slate-700/80 px-3 py-1.5 text-[11px] font-bold text-stone-600 dark:text-gray-200">
              <Type className="h-3.5 w-3.5" />
              {getArabicFontOption(arabicFontFamily).label}
            </span>
            {onToggleTajweed ? (
              <button
                onClick={() => onToggleTajweed(!showTajweed)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition-all cursor-pointer ${
                  showTajweed 
                    ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25' 
                    : 'bg-stone-100 dark:bg-slate-700/80 text-stone-500 dark:text-gray-400 hover:bg-stone-200 dark:hover:bg-slate-700'
                }`}
                title="Klik untuk menyalakan/mematikan warna tajwid"
              >
                <Palette className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{showTajweed ? (language === 'en' ? 'Tajweed ON' : 'Tajwid Aktif') : (language === 'en' ? 'Tajweed OFF' : 'Tajwid Mati')}</span>
              </button>
            ) : showTajweed ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-900/20 px-3 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                <Palette className="h-3.5 w-3.5" />
                {language === 'en' ? 'Tajweed Active' : 'Tajwid Aktif'}
              </span>
            ) : null}
          </div>
        </div>
      </div>
      <div className="hidden sm:block sticky top-0 z-20 px-4 sm:px-6 lg:px-8 pt-2 pb-3 bg-stone-50/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-stone-200/70 dark:border-slate-700/70">
        <div className="mx-auto grid max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-4 rounded-2xl border border-stone-200/80 dark:border-slate-700 bg-white/92 dark:bg-slate-800/92 px-4 py-2 shadow-sm">
          {/* RTL: Next Surah on Left */}
          <div className="flex items-center justify-start">
            {nextSurah ? (
              <button
                onClick={() => handleNavigateSurah(nextSurah.id)}
                className="group inline-flex items-center gap-2 rounded-xl border border-stone-200 dark:border-slate-600 bg-stone-50 dark:bg-slate-700/70 px-3 py-2 text-stone-600 dark:text-gray-300 hover:text-quran-dark dark:hover:text-quran-gold hover:bg-stone-100 dark:hover:bg-slate-700 transition-all"
                title={`${t('next_surah')}: ${nextSurah.transliteration}`}
              >
                <ChevronLeft className="h-4 w-4 group-hover:-translate-x-0.5 transition-transform" />
                <span className="text-xs font-bold">{nextSurah.transliteration}</span>
              </button>
            ) : (
              <div className="w-10" />
            )}
          </div>

          {/* Centered Actions */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-stone-100/50 dark:bg-slate-900/50 rounded-2xl border border-stone-200/50 dark:border-slate-700/50">
              <button
                onClick={() => navigate('/')}
                className="flex items-center gap-2 rounded-xl bg-white dark:bg-slate-800 px-3 py-2 text-gray-600 dark:text-gray-200 shadow-sm border border-stone-200/50 dark:border-slate-700/50 hover:text-quran-gold transition-all"
                title={t('surah_list')}
              >
                <BookOpen className="w-4 h-4" />
                <span className="hidden xl:inline text-xs font-bold">{surah.transliteration}</span>
              </button>
              
              <button 
                onClick={() => setShowMemModal(true)} 
                className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition-all ${isMemMode ? 'bg-quran-dark text-white shadow-md' : 'bg-transparent text-gray-600 dark:text-gray-300 hover:bg-white dark:hover:bg-slate-800 hover:shadow-sm'}`}
              >
                <BrainCircuit className="w-4 h-4" />
                <span>{isMemMode ? getMemLevelLabel(memLevel) : 'Hafalan'}</span>
              </button>

              {isMemMode && (
                <button 
                  onClick={() => setHideTranslation(!hideTranslation)} 
                  className={`p-2 rounded-xl transition-colors ${hideTranslation ? 'bg-red-50 text-red-500 shadow-inner' : 'text-gray-400 hover:bg-white dark:hover:bg-slate-800 hover:shadow-sm'}`}
                  title={hideTranslation ? "Tampilkan Terjemahan" : "Sembunyikan Terjemahan"}
                >
                  {hideTranslation ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              )}
            </div>

            <div className="flex items-center gap-0.5 bg-stone-100/50 dark:bg-slate-900/50 p-1 rounded-2xl border border-stone-200/50 dark:border-slate-700/50">
              {onToggleTajweed && (
                <button 
                  onClick={() => onToggleTajweed(!showTajweed)} 
                  className={`p-2 rounded-xl transition-all cursor-pointer ${showTajweed ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold' : 'text-gray-500 dark:text-gray-400 hover:bg-white dark:hover:bg-slate-800 hover:text-quran-gold'}`} 
                  title={showTajweed ? "Warna Tajwid Aktif (Klik untuk Matikan)" : "Aktifkan Warna Tajwid"}
                >
                  <Palette className="w-4 h-4" />
                </button>
              )}
              <button onClick={() => setShowFontSettings(true)} className="p-2 text-gray-500 dark:text-gray-400 hover:bg-white dark:hover:bg-slate-800 hover:text-quran-gold rounded-xl transition-all" title="Font">
                <Type className="w-4 h-4" />
              </button>
              <button onClick={() => setShowQuickJump(true)} className="p-2 text-gray-500 dark:text-gray-400 hover:bg-white dark:hover:bg-slate-800 hover:text-quran-gold rounded-xl transition-all" title="Cepat">
                <Compass className="w-4 h-4" />
              </button>
            </div>

            <button 
              onClick={() => setShowMushafModeModal(true)} 
              className="flex items-center gap-2 rounded-xl bg-gradient-to-br from-quran-dark to-[#1a3a33] px-5 py-2 text-xs font-bold text-white shadow-lg shadow-quran-dark/20 hover:opacity-90 active:scale-95 transition-all"
            >
              <BookOpen className="w-4 h-4 text-quran-gold" />
              <span>Mushaf</span>
            </button>
          </div>

          {/* RTL: Prev Surah on Right */}
          <div className="flex items-center justify-end">
            {prevSurah ? (
              <button
                onClick={() => handleNavigateSurah(prevSurah.id)}
                className="group inline-flex items-center gap-2 rounded-xl border border-stone-200 dark:border-slate-600 bg-stone-50 dark:bg-slate-700/70 px-3 py-2 text-stone-600 dark:text-gray-300 hover:text-quran-dark dark:hover:text-quran-gold hover:bg-stone-100 dark:hover:bg-slate-700 transition-all"
                title={`${t('prev_surah')}: ${prevSurah.transliteration}`}
              >
                <span className="text-xs font-bold">{prevSurah.transliteration}</span>
                <ChevronRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
              </button>
            ) : (
              <div className="w-10" />
            )}
          </div>
        </div>
      </div>

      <div className="flex-1">
          <Virtuoso
            ref={virtuosoRef}
            style={{ height: '100%' }}
            data={surah.verses}
            rangeChanged={handleRangeChanged}
            components={{
                Scroller: virtuosoScroller,
                Header: VirtualizedHeader
            }}
            itemContent={(index, verse) => {
                const prevVerse = index > 0 ? surah.verses[index - 1] : null;
                const isNewPage = verse.page_number && (!prevVerse || prevVerse.page_number !== verse.page_number);
                const isNewJuz = verse.juz_number && (!prevVerse || prevVerse.juz_number !== verse.juz_number);
                const isNewHizb = verse.hizb_number && (!prevVerse || prevVerse.hizb_number !== verse.hizb_number);
                const isNewRuku = verse.ruku_number && (!prevVerse || prevVerse.ruku_number !== verse.ruku_number);

                return (
                    <div className="mx-4 sm:mx-6 lg:mx-8 mb-4">
                        {/* Boundaries Dividers */}
                        {(isNewPage || isNewJuz || isNewHizb || isNewRuku) && (
                            <div className="mb-4 sm:mb-6 flex items-center gap-1.5 sm:gap-3">
                                <div className="h-px flex-1 min-w-[8px] sm:min-w-[16px] bg-gradient-to-r from-transparent via-stone-200 dark:via-slate-700 to-stone-200/80 dark:to-slate-700/80"></div>
                                <div className="inline-flex items-center gap-1 sm:gap-1.5 p-0.5 sm:p-1 rounded-full bg-stone-100/90 dark:bg-slate-800/90 border border-stone-200/80 dark:border-slate-700/80 shadow-xs flex-nowrap shrink-0 max-w-full">
                                    {isNewJuz && (
                                        <span className="px-2 py-0.5 sm:px-2.5 sm:py-0.5 bg-quran-dark dark:bg-slate-900 text-white dark:text-amber-200 text-[10px] sm:text-[11px] font-bold rounded-full uppercase tracking-tight sm:tracking-wide shadow-xs border border-transparent dark:border-amber-500/20 whitespace-nowrap">
                                            Juz {verse.juz_number}
                                        </span>
                                    )}
                                    {isNewHizb && (
                                        <span className="px-2 py-0.5 sm:px-2.5 sm:py-0.5 bg-emerald-600 dark:bg-emerald-900/80 text-white dark:text-emerald-200 text-[10px] sm:text-[11px] font-bold rounded-full uppercase tracking-tight sm:tracking-wide shadow-xs border border-transparent dark:border-emerald-700/30 whitespace-nowrap">
                                            Hizb {verse.hizb_number}
                                        </span>
                                    )}
                                    {isNewPage && (
                                        <span className="px-2 py-0.5 sm:px-2.5 sm:py-0.5 bg-quran-gold dark:bg-amber-600/90 text-white dark:text-amber-100 text-[10px] sm:text-[11px] font-bold rounded-full uppercase tracking-tight sm:tracking-wide shadow-xs border border-transparent dark:border-amber-500/30 whitespace-nowrap">
                                            {language === 'en' ? 'Page' : 'Hal'} {verse.page_number}
                                        </span>
                                    )}
                                    {isNewRuku && (
                                        <span className="px-2 py-0.5 sm:px-2.5 sm:py-0.5 bg-white dark:bg-slate-700 text-stone-600 dark:text-slate-200 text-[10px] sm:text-[11px] font-bold border border-stone-200/90 dark:border-slate-600 rounded-full uppercase tracking-tight sm:tracking-wide shadow-xs whitespace-nowrap">
                                            Ruku {verse.ruku_number}
                                        </span>
                                    )}
                                </div>
                                <div className="h-px flex-1 min-w-[8px] sm:min-w-[16px] bg-gradient-to-l from-transparent via-stone-200 dark:via-slate-700 to-stone-200/80 dark:to-slate-700/80"></div>
                            </div>
                        )}

                        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-stone-100 dark:border-slate-700 p-2 md:p-8">
                            <VerseItem 
                                key={verse.id} 
                                verse={verse} 
                                surahId={surah.id} 
                                totalVerses={surah.total_verses} 
                                surahName={surah.transliteration} 
                                verseTranslation={showTranslation ? verse.translation : undefined} 
                                verseTafsir={showTafsir ? verse.tafsir : undefined} 
                                isBookmarked={bookmarkedVerses.includes(verse.id)} 
                                isLastRead={lastReadVerse === verse.id} 
                                hasNote={versesWithNotes.includes(verse.id)} 
                                showWordByWord={showWordByWord} 
                                memorizationMode={{ isActive: isMemMode, level: memLevel, hideTranslation: hideTranslation }} 
                                onToggleBookmark={handleToggleBookmark} 
                                onSetLastRead={handleSetLastRead} 
                                onTakeNote={handleTakeNote} 
                                onWordClick={(word) => setSelectedWord({ word, verseId: verse.id })} 
                                onUpdateKhatam={handleUpdateKhatam} 
                                onShare={handleShareVerse} 
                                isAudioPlaying={audioSurah === surah.id && audioVerse === verse.id} 
                                onPlayAudio={() => playVerse(surah.id, verse.id, surah.total_verses, surah.transliteration)} 
                                arabicFontSize={arabicFontSize} 
                                translationFontSize={translationFontSize} 
                                arabicFontFamily={arabicFontFamily}
                                isTajweedMode={showTajweed}
                                onOpenMatchingAyah={(vId) => setMatchingAyahModalVerse(vId)}
                                onOpenVerseAction={(v) => setSelectedVerseForAction(v)}
                            />
                        </div>
                    </div>
                );
            }}
          />
      </div>

      <div className="hidden sm:block">
        <BackToTopFAB show={showBackToTop} onClick={handleScrollToTop} />
      </div>

      <div className={`sm:hidden fixed ${currentSurah !== null ? 'bottom-24' : 'bottom-4'} left-4 right-4 z-20 transition-all duration-300 ${mobileNavVisible ? 'translate-y-0 opacity-100' : 'translate-y-[150%] opacity-0 pointer-events-none'}`}>
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 rounded-2xl border border-stone-200/80 dark:border-slate-700 bg-white/95 dark:bg-slate-800/95 px-2 py-2 shadow-[0_-8px_24px_rgba(15,23,42,0.12)] backdrop-blur-md">
          {/* RTL: Next Surah (higher ID) on LEFT */}
          {nextSurah ? (
            <button
              onClick={() => handleNavigateSurah(nextSurah.id)}
              className="flex min-w-0 flex-1 items-center gap-1.5 rounded-xl px-2 py-2 text-left text-stone-600 dark:text-gray-300 transition-colors hover:bg-stone-50 dark:hover:bg-slate-700 hover:text-quran-dark dark:hover:text-quran-gold"
              title={`${t('next_surah')}: ${nextSurah.transliteration}`}
            >
              <ChevronLeft className="h-4 w-4 flex-shrink-0" />
              <div className="min-w-0">
                <div className="truncate text-xs sm:text-sm font-bold">{nextSurah.transliteration}</div>
              </div>
            </button>
          ) : (
            <div className="flex-1" />
          )}

          {/* Back to Top button in center */}
          <button
            onClick={handleScrollToTop}
            className="flex items-center justify-center p-2 rounded-xl bg-stone-100 dark:bg-slate-700 text-quran-dark dark:text-quran-gold hover:bg-stone-200 dark:hover:bg-slate-600 transition-colors shrink-0 shadow-sm cursor-pointer"
            title={language === 'en' ? 'Back to top' : 'Kembali ke atas'}
          >
            <ArrowUp className="h-4 w-4" />
          </button>

          {/* RTL: Previous Surah (lower ID) on RIGHT */}
          {prevSurah ? (
            <button
              onClick={() => handleNavigateSurah(prevSurah.id)}
              className="flex min-w-0 flex-1 items-center justify-end gap-1.5 rounded-xl px-2 py-2 text-right text-stone-600 dark:text-gray-300 transition-colors hover:bg-stone-50 dark:hover:bg-slate-700 hover:text-quran-dark dark:hover:text-quran-gold"
              title={`${t('prev_surah')}: ${prevSurah.transliteration}`}
            >
              <div className="min-w-0 text-right">
                <div className="truncate text-xs sm:text-sm font-bold">{prevSurah.transliteration}</div>
              </div>
              <ChevronRight className="h-4 w-4 flex-shrink-0" />
            </button>
          ) : (
            <div className="flex-1" />
          )}
        </div>
      </div>

      <NoteEditorModal isOpen={isNoteModalOpen} onClose={() => setIsNoteModalOpen(false)} onSave={handleSaveNote} surahName={surah.transliteration} verseId={editingVerseId || 0} initialText={currentNoteText} />
      {selectedWord && (
        <WordDetailModal
          word={selectedWord.word}
          surahId={surah.id}
          verseId={selectedWord.verseId}
          isOpen={!!selectedWord}
          onClose={() => setSelectedWord(null)}
        />
      )}
      <SurahInfoModal 
        isOpen={showInfoModal} 
        onClose={() => setShowInfoModal(false)} 
        info={surahInfo} 
        surah={surah} 
        isLoading={loadingInfo} 
        onDownload={() => handleOpenInfo(true)}
      />
      <QuickJumpModal isOpen={showQuickJump} onClose={() => setShowQuickJump(false)} surahs={allSurahs} currentSurahId={surah.id} onNavigate={handleQuickJump} />
      <FontSettingsModal
        isOpen={showFontSettings}
        onClose={() => setShowFontSettings(false)}
        arabicFontFamily={arabicFontFamily}
        onArabicFontFamilyChange={(fontId) => {
            setArabicFontFamily(fontId);
            StorageService.setArabicFontFamily(fontId);
        }}
        arabicFontSize={arabicFontSize}
        onArabicFontSizeChange={(size) => {
            setArabicFontSize(size);
            StorageService.setArabicFontSize(size);
        }}
        translationFontSize={translationFontSize}
        onTranslationFontSizeChange={(size) => {
            setTranslationFontSize(size);
            StorageService.setTranslationFontSize(size);
        }}
      />
      {shareData && <ShareVerseModal isOpen={true} onClose={() => setShareData(null)} surahName={shareData.surahName} verseNumber={shareData.verse.id} arabicText={shareData.verse.text} translationText={shareData.verse.translation || ''} />}
      <MemorizationSettingsModal 
        isOpen={showMemModal} 
        onClose={() => setShowMemModal(false)} 
        level={memLevel} 
        onLevelChange={setMemLevel} 
        isActive={isMemMode} 
        onToggleActive={setIsMemMode}
        repeatSettings={repeatSettings}
        onRepeatSettingsChange={setRepeatSettings}
        currentTotalVerses={surah?.total_verses || 1}
      />
      {showMushafModeModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center px-4 animate-fade-in">
            <div className="absolute inset-0 bg-quran-dark/80 dark:bg-black/80 backdrop-blur-sm" onClick={() => setShowMushafModeModal(false)} />
            <div className="relative bg-white dark:bg-slate-800 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-white/10">
                <div className="px-6 py-4 border-b border-stone-100 dark:border-slate-700 flex items-center justify-between bg-stone-50 dark:bg-slate-700/50">
                    <h3 className="font-bold text-quran-dark dark:text-white font-serif text-lg">{t('mushaf_mode_modal_title')}</h3>
                    <button onClick={() => setShowMushafModeModal(false)} className="p-1 rounded-full hover:bg-stone-200 dark:hover:bg-slate-600 text-gray-400 transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>
                <div className="p-6 space-y-4">
                    <button
                        onClick={() => openMushafMode('mushaf-text')}
                        className={`w-full text-left p-4 rounded-xl border transition-all ${
                            defaultMushafMode === 'text'
                                ? 'border-quran-gold bg-quran-gold/5 dark:bg-quran-gold/10'
                                : 'border-stone-200 dark:border-slate-600 bg-white dark:bg-slate-700'
                        }`}
                    >
                        <div className="flex items-center justify-between">
                            <div className="font-bold text-gray-800 dark:text-gray-100">{t('mushaf_mode_text')}</div>
                            {defaultMushafMode === 'text' && <span className="text-[10px] font-bold text-quran-gold">Default</span>}
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{t('mushaf_mode_text_desc')}</p>
                    </button>
                    <button
                        onClick={() => openMushafMode('mushaf')}
                        className={`w-full text-left p-4 rounded-xl border transition-all ${
                            defaultMushafMode === 'image'
                                ? 'border-quran-gold bg-quran-gold/5 dark:bg-quran-gold/10'
                                : 'border-stone-200 dark:border-slate-600 bg-white dark:bg-slate-700'
                        }`}
                    >
                        <div className="flex items-center justify-between">
                            <div className="font-bold text-gray-800 dark:text-gray-100">{t('mushaf_mode_image')}</div>
                            {defaultMushafMode === 'image' && <span className="text-[10px] font-bold text-quran-gold">Default</span>}
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{t('mushaf_mode_image_desc')}</p>
                    </button>
                </div>
            </div>
        </div>
      )}
      
      <ConfirmationModal 
          isOpen={showKhatamConfirm}
          onClose={() => { setShowKhatamConfirm(false); setPendingKhatamVerse(null); }}
          onConfirm={performKhatamUpdate}
          title={language === 'en' ? 'Update Khatam?' : 'Update Khatam?'}
          message={pendingKhatamVerse ? (language === 'en' ? `You will update your Khatam progress to page ${pendingKhatamVerse.page} (Surah ${surah.transliteration}, Verse ${pendingKhatamVerse.id}). Continue?` : `Anda akan memperbarui progres khatam Anda ke halaman ${pendingKhatamVerse.page} (Surat ${surah.transliteration} Ayat ${pendingKhatamVerse.id}). Lanjutkan?`) : ''}
          confirmText={language === 'en' ? 'Yes, Update' : 'Ya, Update'}
          variant="primary"
      />

      {matchingAyahModalVerse !== null && surah && (
          <MatchingAyahModal
              isOpen={matchingAyahModalVerse !== null}
              onClose={() => setMatchingAyahModalVerse(null)}
              surahId={surah.id}
              surahName={surah.transliteration}
              verseId={matchingAyahModalVerse}
          />
      )}

      {selectedVerseForAction && surah && (
        <AyahThemeTopicModal
          isOpen={selectedVerseForAction !== null}
          onClose={() => setSelectedVerseForAction(null)}
          surahId={surah.id}
          surahName={surah.transliteration}
          verse={{
            ...selectedVerseForAction,
            numberInSurah: selectedVerseForAction.id,
          }}
          arabicFontFamilyStyle={getArabicFontOption(arabicFontFamily)?.fontFamily}
          onOpenMatchingAyah={(vId) => {
            setSelectedVerseForAction(null);
            setMatchingAyahModalVerse(vId);
          }}
        />
      )}
    </div>
  );
};

export default SurahDetailPage;
