// src/components/Dashboard.jsx
import { useState, useEffect, useRef, useCallback } from 'react';
const API_URL = import.meta.env.VITE_API_URL || "https://reading-tracker-api-8jpa.onrender.com";
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { Trash2, Sun, Moon, LogOut, CheckCircle, BookOpen, Star, AlertTriangle, Download, Target, BarChart3, Search, ChevronLeft, ChevronRight, X } from 'lucide-react';
import './Dashboard.css';

const getFilenameFromContentDisposition = (headerValue, fallback = 'reading-tracker-books.csv') => {
  if (!headerValue || typeof headerValue !== 'string') return fallback;

  let extracted = '';
  const utf8Match = headerValue.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      extracted = decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, ''));
    } catch {
      extracted = '';
    }
  }

  if (!extracted) {
    const basicMatch = headerValue.match(/filename\s*=\s*(?:"([^"]+)"|([^;\r\n]+))/i);
    if (basicMatch) {
      extracted = (basicMatch[1] || basicMatch[2] || '').trim();
    }
  }

  const withoutPath = extracted.split(/[\\/]/).pop() || '';
  const cleanName = Array.from(withoutPath)
    .filter((ch) => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) !== 127)
    .join('')
    .replace(/[<>:"|?*]/g, '_')
    .trim();

  return cleanName || fallback;
};

const CURRENT_YEAR = new Date().getUTCFullYear();
const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const DEFAULT_LIMIT = 20;
const LIMIT_OPTIONS = [6, 12, 20, 50];

const parseBooleanHeader = (value, fallback = false) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return value.trim().toLowerCase() === 'true';
  return fallback;
};

const parseIntHeader = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
};

const parsePaginationHeaders = (headers = {}, fallbackPage = 1, fallbackLimit = DEFAULT_LIMIT, itemCount = 0) => {
  const totalCount = parseIntHeader(headers['x-total-count'], itemCount);
  const limit = Math.max(1, parseIntHeader(headers['x-limit'], fallbackLimit));
  const page = Math.max(1, parseIntHeader(headers['x-page'], fallbackPage));
  const computedTotalPages = totalCount > 0 ? Math.ceil(totalCount / limit) : 0;
  const totalPages = parseIntHeader(headers['x-total-pages'], computedTotalPages);
  const hasPrevPage = parseBooleanHeader(headers['x-has-prev-page'], page > 1 && totalPages > 0);
  const hasNextPage = parseBooleanHeader(headers['x-has-next-page'], totalPages > 0 && page < totalPages);

  return { totalCount, page, limit, totalPages, hasPrevPage, hasNextPage };
};

function Dashboard() {
  const [bukuList, setBukuList] = useState([]);
  const [loading, setLoading] = useState(true);

  const [queryPencarian, setQueryPencarian] = useState('');
  const [hasilPencarian, setHasilPencarian] = useState([]);
  const [loadingCari, setLoadingCari] = useState(false);
  const [lastSearchQuery, setLastSearchQuery] = useState('');
  const [loadingExport, setLoadingExport] = useState(false);

  const [selectedYear, setSelectedYear] = useState(CURRENT_YEAR);
  const [stats, setStats] = useState(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState(false);

  const [profile, setProfile] = useState(null);
  const [isEditingGoal, setIsEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [bookToDelete, setBookToDelete] = useState(null);

  const [toast, setToast] = useState(null);
  const [modalConfig, setModalConfig] = useState({
    isOpen: false,
    bukuPilihan: null,
    inputHal: '300',
    startHal: '0',
  });
  const [filterStatus, setFilterStatus] = useState('all'); // Pilihan: 'all', 'unread', 'reading', 'completed'
  const [pageDrafts, setPageDrafts] = useState({});

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [collectionQuery, setCollectionQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [sortBy, setSortBy] = useState('id');
  const [order, setOrder] = useState('desc');
  const [loadingBooks, setLoadingBooks] = useState(false);
  const [booksError, setBooksError] = useState(false);
  const [pagination, setPagination] = useState({
    totalCount: 0,
    page: 1,
    limit: DEFAULT_LIMIT,
    totalPages: 0,
    hasPrevPage: false,
    hasNextPage: false,
  });

  const [isDarkMode, setIsDarkMode] = useState(() => {
    return localStorage.getItem('theme') === 'dark';
  });

  const navigate = useNavigate();
  const toastTimerRef = useRef(null);
  const statsReqIdRef = useRef(0);
  const booksReqIdRef = useRef(0);
  const skipBlurBookIdRef = useRef(null);

  const showToast = useCallback((message, type = 'info') => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.setAttribute('data-theme', 'dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.setAttribute('data-theme', 'light');
      localStorage.setItem('theme', 'light');
    }
  }, [isDarkMode]);

  const fetchStats = useCallback(async (year) => {
    const token = localStorage.getItem('token');
    if (!token) return;

    const reqId = ++statsReqIdRef.current;
    setLoadingStats(true);
    setStatsError(false);

    try {
      const response = await axios.get(`${API_URL}/books/stats`, {
        params: { year },
        headers: { Authorization: `Bearer ${token}` },
      });

      if (reqId !== statsReqIdRef.current) return;
      setStats(response.data);
    } catch (error) {
      if (reqId !== statsReqIdRef.current) return;
      if (error.response?.status === 401) {
        localStorage.removeItem('token');
        navigate('/login');
        return;
      }
      setStatsError(true);
    } finally {
      if (reqId === statsReqIdRef.current) {
        setLoadingStats(false);
      }
    }
  }, [navigate]);

  const fetchBooks = useCallback(
    async (override = {}) => {
      const token = localStorage.getItem('token');
      if (!token) {
        navigate('/login');
        return;
      }

      const targetPage = override.page ?? page;
      const targetLimit = override.limit ?? limit;
      const targetStatus = override.status ?? filterStatus;
      const targetQuery = override.q ?? appliedQuery;
      const targetSortBy = override.sortBy ?? sortBy;
      const targetOrder = override.order ?? order;

      const params = {
        page: targetPage,
        limit: targetLimit,
        sortBy: targetSortBy,
        order: targetOrder,
      };
      if (targetStatus !== 'all') params.status = targetStatus;
      if (targetQuery) params.q = targetQuery;

      const reqId = ++booksReqIdRef.current;
      setLoadingBooks(true);
      setBooksError(false);

      try {
        const response = await axios.get(`${API_URL}/books`, {
          params,
          headers: { Authorization: `Bearer ${token}` },
        });

        if (reqId !== booksReqIdRef.current) return;

        const items = Array.isArray(response.data) ? response.data : [];
        const meta = parsePaginationHeaders(
          response.headers,
          targetPage,
          targetLimit,
          items.length
        );

        setBukuList(items);
        setPagination(meta);
      } catch (error) {
        if (reqId !== booksReqIdRef.current) return;
        if (error.response?.status === 401) {
          localStorage.removeItem('token');
          navigate('/login');
          return;
        }
        setBooksError(true);
        showToast(error.response?.data?.message || 'Gagal mengambil daftar buku.', 'error');
      } finally {
        if (reqId === booksReqIdRef.current) {
          setLoadingBooks(false);
          setLoading(false);
        }
      }
    },
    [page, limit, filterStatus, appliedQuery, sortBy, order, navigate, showToast]
  );

  // Debounce 400ms agar tidak menembak API setiap kali tombol keyboard ditekan
  useEffect(() => {
    const trimmed = collectionQuery.trim();
    if (trimmed === appliedQuery) return;

    const timer = setTimeout(() => {
      setAppliedQuery(trimmed);
      setPage(1);
    }, 400);

    return () => clearTimeout(timer);
  }, [collectionQuery, appliedQuery]);

  useEffect(() => {
    fetchBooks();
  }, [fetchBooks]);

  const handleFilterChange = (nextStatus) => {
    if (nextStatus === filterStatus) return;
    setFilterStatus(nextStatus);
    setPage(1);
  };

  const handleSortByChange = (e) => {
    setSortBy(e.target.value);
    setPage(1);
  };

  const handleToggleOrder = () => {
    setOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    setPage(1);
  };

  const handleLimitChange = (e) => {
    const nextLimit = Number(e.target.value);
    setLimit(nextLimit);
    setPage(1);
  };

  const handleSubmitCollectionSearch = (e) => {
    e.preventDefault();
    const trimmed = collectionQuery.trim();
    if (trimmed === appliedQuery) return;
    setAppliedQuery(trimmed);
    setPage(1);
  };

  const handleClearCollectionSearch = () => {
    setCollectionQuery('');
    if (appliedQuery !== '') {
      setAppliedQuery('');
      setPage(1);
    }
  };

  const handleResetCollectionFilters = () => {
    setFilterStatus('all');
    setCollectionQuery('');
    setAppliedQuery('');
    setPage(1);
  };

  useEffect(() => {
    // Mengambil token dari Local Storage
    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/login');
      return;
    }

    const fetchProfile = async () => {
      try {
        const response = await axios.get(`${API_URL}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (response.data?.user) {
          setProfile(response.data.user);
        }
      } catch (error) {
        if (error.response?.status === 401) {
          localStorage.removeItem('token');
          navigate('/login');
        }
      }
    };

    fetchProfile();
  }, [navigate]);

  useEffect(() => {
    fetchStats(selectedYear);
  }, [selectedYear, fetchStats]);

  const clearPageDraft = (bookId) => {
    setPageDrafts((prev) => {
      if (!(bookId in prev)) return prev;
      const next = { ...prev };
      delete next[bookId];
      return next;
    });
  };

  // fungsi mencari buku ke open library
  const handleCariBuku = async (e) => {
    e.preventDefault();
    const trimmedQuery = queryPencarian.trim();
    if (!trimmedQuery) return;

    setLoadingCari(true);
    setHasilPencarian([]);
    setLastSearchQuery('');
    const token = localStorage.getItem('token');

    try {
      // Menembak ke backend dengan query param yang otomatis di-encode Axios
      const response = await axios.get(`${API_URL}/books/search`, {
        params: { title: trimmedQuery },
        headers: { Authorization: `Bearer ${token}` }
      });

      const results = Array.isArray(response.data?.results) ? response.data.results : [];
      setHasilPencarian(results);
      setLastSearchQuery(trimmedQuery);
    } catch (error) {
      showToast(error.response?.data?.message || "Terjadi kesalahan saat mencari buku.", "error");
    } finally {
      setLoadingCari(false);
    }
  };

  // fungsi membuka modal tambah buku
  const handleKlikTambah = (bukuPilihan) => {
    const totalHal = Number(bukuPilihan.totalPages) || 0;

    setModalConfig({
      isOpen: true,
      bukuPilihan,
      inputHal: String(totalHal > 0 ? totalHal : 300),
      startHal: '0',
    });
  };

  // Fungsi riil penembak Axios
  const eksekusiSimpanBuku = async () => {
    const { bukuPilihan, inputHal, startHal } = modalConfig;
    if (!bukuPilihan) return;

    const startRaw = String(startHal ?? '').trim();
    const endRaw = String(inputHal ?? '').trim();

    const startPage = startRaw === '' ? 0 : Number(startRaw);
    const endPage = endRaw === '' ? NaN : Number(endRaw);

    if (!Number.isInteger(startPage) || startPage < 0) {
      showToast("Halaman awal harus berupa bilangan bulat minimal 0.", "error");
      return;
    }

    if (!Number.isInteger(endPage) || endPage < 1) {
      showToast("Total halaman buku harus berupa bilangan bulat minimal 1.", "error");
      return;
    }

    if (endPage <= startPage) {
      showToast("Total halaman buku harus lebih besar dari halaman awal.", "error");
      return;
    }

    const token = localStorage.getItem('token');
    const dataBukuBaru = {
      title: bukuPilihan.title,
      author: bukuPilihan.author,
      startPage,
      endPage,
      coverUrl: bukuPilihan.coverUrl || null
    };

    try {
      await axios.post(`${API_URL}/books`, dataBukuBaru, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setHasilPencarian([]);
      setQueryPencarian('');
      setLastSearchQuery('');
      setModalConfig({ isOpen: false, bukuPilihan: null, inputHal: '300', startHal: '0' });

      // Jika tab saat ini bukan "Semua" atau "Belum Dibaca", pindahkan otomatis
      if (filterStatus !== 'all' && filterStatus !== 'unread') {
        setFilterStatus('unread');
        setPage(1);
      } else {
        fetchBooks();
      }
      fetchStats(selectedYear);

      showToast(`Buku "${bukuPilihan.title}" berhasil ditambahkan!`, "success");
    } catch (error) {
      showToast(error.response?.data?.message || "Gagal menambahkan buku.", "error");
    }
  };

  // Membuka modal dan menyimpan ID buku yang akan dihapus
  const handleHapusBuku = (id) => {
    setBookToDelete(id);
    setIsDeleteModalOpen(true);
  };

  // Mengeksekusi penghapusan
  const executeHapusBuku = async () => {
    if (!bookToDelete) return;
    const token = localStorage.getItem('token');

    try {
      await axios.delete(`${API_URL}/books/${bookToDelete}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (bukuList.length === 1 && page > 1) {
        setPage((prev) => Math.max(1, prev - 1));
      } else {
        fetchBooks();
      }
      fetchStats(selectedYear);
      clearPageDraft(bookToDelete);
      showToast("Buku berhasil dihapus", "success");
    } catch (error) {
      showToast(error.response?.data?.message || "Gagal menghapus buku", "error");
    } finally {
      setIsDeleteModalOpen(false);
      setBookToDelete(null);
    }
  };

  // Menutup modal jika batal
  const cancelHapusBuku = () => {
    setIsDeleteModalOpen(false);
    setBookToDelete(null);
  };

  // fungsi untuk update progress buku ke backend
  const handleUpdateProgres = async (buku, targetPage) => {
    const token = localStorage.getItem('token');
    const pageNumber = Number(targetPage);

    if (!Number.isInteger(pageNumber)) {
      showToast("Nomor halaman harus berupa bilangan bulat.", "error");
      clearPageDraft(buku.id);
      return;
    }

    if (pageNumber < buku.startPage) {
      showToast(`Halaman tidak boleh lebih kecil dari halaman awal (${buku.startPage} hal).`, "error");
      clearPageDraft(buku.id);
      return;
    }

    if (buku.endPage > 0 && pageNumber > buku.endPage) {
      showToast(`Halaman tidak boleh melebihi total halaman (${buku.endPage} hal).`, "error");
      clearPageDraft(buku.id);
      return;
    }

    try {
      const response = await axios.put(
        `${API_URL}/books/${buku.id}/progress`,
        { currentPage: pageNumber },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const updatedBook = response.data.book;

      const leftCurrentFilter =
        filterStatus !== 'all' && updatedBook.status !== filterStatus;
      if (leftCurrentFilter && bukuList.length === 1 && page > 1) {
        setPage((prev) => Math.max(1, prev - 1));
      } else {
        fetchBooks();
      }
      fetchStats(selectedYear);

      if (updatedBook.status === 'completed' && buku.status !== 'completed') {
        showToast(response.data.message, "success");
      }
    } catch (error) {
      showToast(error.response?.data?.message || "Gagal memperbarui progres.", "error");
    } finally {
      clearPageDraft(buku.id);
    }
  };

  // Mengirim draft halaman hanya saat onBlur atau Enter
  const handleCommitProgres = async (buku) => {
    const raw = pageDrafts[buku.id];
    if (raw === undefined) return;

    const trimmed = String(raw).trim();
    if (trimmed === '') {
      clearPageDraft(buku.id);
      return;
    }

    const parsed = Number(trimmed);
    if (!Number.isInteger(parsed)) {
      showToast("Nomor halaman harus berupa bilangan bulat.", "error");
      clearPageDraft(buku.id);
      return;
    }

    if (parsed === buku.currentPage) {
      clearPageDraft(buku.id);
      return;
    }

    await handleUpdateProgres(buku, parsed);
  };

  // Payload parsial: { rating } atau { review } saja
  const handleUpdateReview = async (id, payload) => {
    const token = localStorage.getItem('token');
    try {
      const response = await axios.put(
        `${API_URL}/books/${id}/review`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const updatedBook = response.data.book;
      const hasRating = Object.prototype.hasOwnProperty.call(payload, 'rating');
      if (hasRating && sortBy === 'rating') {
        fetchBooks();
      } else {
        setBukuList((prev) =>
          prev.map((item) => {
            if (item.id !== id) return item;
            return {
              ...item,
              ...(hasRating ? { rating: updatedBook.rating } : {}),
              ...(Object.prototype.hasOwnProperty.call(payload, 'review') ? { review: updatedBook.review } : {}),
            };
          })
        );
      }
      if (hasRating) {
        fetchStats(selectedYear);
      }

      showToast(response.data.message || "Ulasan berhasil disimpan!", "success");
    } catch (error) {
      showToast(error.response?.data?.message || "Gagal menyimpan ulasan.", "error");
    }
  };

  // Mengekspor seluruh koleksi buku ke file CSV dengan nama file dari header server
  const handleExportCsv = async () => {
    if (loadingExport) return;
    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/login');
      return;
    }

    setLoadingExport(true);
    try {
      const response = await axios.get(`${API_URL}/books/export`, {
        params: { format: 'csv' },
        headers: { Authorization: `Bearer ${token}` },
        responseType: 'blob',
      });

      const contentDisposition = response.headers?.['content-disposition'];
      const filename = getFilenameFromContentDisposition(contentDisposition);

      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
      const objectUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1000);

      showToast(`File "${filename}" berhasil diunduh!`, 'success');
    } catch (error) {
      if (error.response?.status === 401) {
        localStorage.removeItem('token');
        navigate('/login');
        return;
      }

      let errorMessage = 'Gagal mengekspor data buku ke CSV.';
      if (error.response?.data instanceof Blob) {
        try {
          const text = await error.response.data.text();
          const parsed = JSON.parse(text);
          if (parsed?.message) errorMessage = parsed.message;
        } catch {
          // Pertahankan pesan fallback jika isi Blob bukan JSON
        }
      } else if (error.response?.data?.message) {
        errorMessage = error.response.data.message;
      }

      showToast(errorMessage, 'error');
    } finally {
      setLoadingExport(false);
    }
  };

  const currentGoalTarget =
    profile !== null ? profile.yearlyGoal : (stats?.yearlyGoal?.target ?? null);

  const handleOpenEditGoal = () => {
    setGoalDraft(currentGoalTarget !== null ? String(currentGoalTarget) : '');
    setIsEditingGoal(true);
  };

  const handleSaveGoal = async (e) => {
    e.preventDefault();
    if (savingGoal) return;

    const trimmed = goalDraft.trim();
    if (!/^\d+$/.test(trimmed)) {
      showToast('Target baca harus berupa bilangan bulat antara 1 sampai 1000.', 'error');
      return;
    }

    const parsedGoal = Number(trimmed);
    if (parsedGoal < 1 || parsedGoal > 1000) {
      showToast('Target baca tahunan harus berada di antara 1 dan 1000 buku.', 'error');
      return;
    }

    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/login');
      return;
    }

    setSavingGoal(true);
    try {
      const response = await axios.patch(
        `${API_URL}/auth/me`,
        { yearlyGoal: parsedGoal },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (response.data?.user) {
        setProfile(response.data.user);
      }
      setIsEditingGoal(false);
      await fetchStats(selectedYear);
      showToast(response.data?.message || 'Target baca berhasil disimpan!', 'success');
    } catch (error) {
      if (error.response?.status === 401) {
        localStorage.removeItem('token');
        navigate('/login');
        return;
      }
      showToast(error.response?.data?.message || 'Gagal menyimpan target baca.', 'error');
    } finally {
      setSavingGoal(false);
    }
  };

  const handleClearGoal = async () => {
    if (savingGoal) return;
    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/login');
      return;
    }

    setSavingGoal(true);
    try {
      const response = await axios.patch(
        `${API_URL}/auth/me`,
        { yearlyGoal: null },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (response.data?.user) {
        setProfile(response.data.user);
      }
      setIsEditingGoal(false);
      setGoalDraft('');
      await fetchStats(selectedYear);
      showToast('Target baca tahunan dihapus.', 'info');
    } catch (error) {
      if (error.response?.status === 401) {
        localStorage.removeItem('token');
        navigate('/login');
        return;
      }
      showToast(error.response?.data?.message || 'Gagal menghapus target baca.', 'error');
    } finally {
      setSavingGoal(false);
    }
  };

  // fungsi logout
  const handleLogout = () => {
    localStorage.removeItem('token');
    navigate('/login');
  };

  const terjemahkanStatus = (statusSistem) => {
    if (statusSistem === 'unread') return 'Belum Dibaca';
    if (statusSistem === 'reading') return 'Sedang Dibaca';
    if (statusSistem === 'completed') return 'Selesai';
    return statusSistem;
  };

  // format tanggal mulai dan selesai baca
  const formatTanggal = (tanggalIso) => {
    if (!tanggalIso) return null;
    return new Date(tanggalIso).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  };

  // Hitungan lokal sebagai fallback sementara jika /books/stats gagal dimuat
  const totalBukuTersimpan = pagination.totalCount || bukuList.length;
  const totalBukuTamat = bukuList.filter((buku) => buku.status === 'completed').length;
  const totalHalamanDibaca = bukuList.reduce((akumulator, buku) => akumulator + (buku.currentPage || 0), 0);

  const totalBukuDisplay = stats?.summary?.totalBooks ?? totalBukuTersimpan;
  const totalTamatDisplay = stats?.summary?.completedBooks ?? totalBukuTamat;
  const totalHalamanDisplay = stats?.summary?.totalPagesRead ?? totalHalamanDibaca;
  const avgRatingDisplay =
    stats?.summary?.averageRating !== null && stats?.summary?.averageRating !== undefined
      ? `${stats.summary.averageRating.toFixed(1)} / 5`
      : '—';
  const ratedBooksCount = stats?.summary?.ratedBooksCount ?? 0;

  const goalCompleted = stats?.yearlyGoal?.completed ?? 0;
  const goalRemaining =
    currentGoalTarget !== null
      ? (stats?.yearlyGoal?.remaining ?? Math.max(0, currentGoalTarget - goalCompleted))
      : null;
  const goalPercent =
    currentGoalTarget !== null
      ? (stats?.yearlyGoal?.progressPercent ?? Math.min(100, Math.round((goalCompleted / currentGoalTarget) * 100)))
      : 0;
  const isGoalReached =
    currentGoalTarget !== null
      ? (stats?.yearlyGoal?.isReached ?? goalCompleted >= currentGoalTarget)
      : false;

  const monthlyData =
    Array.isArray(stats?.monthly) && stats.monthly.length === 12
      ? stats.monthly
      : MONTH_LABELS.map((_, idx) => ({ month: idx + 1, completed: 0 }));
  const maxMonthly = Math.max(1, ...monthlyData.map((m) => m.completed));
  const currentMonthUtc = new Date().getUTCMonth() + 1;

  // Data sudah disaring, diurutkan, dan dipotong per halaman oleh server
  const bukuTampil = bukuList;
  const isFilteringCollection = filterStatus !== 'all' || appliedQuery !== '';
  const startItem =
    pagination.totalCount === 0 || bukuList.length === 0
      ? 0
      : (pagination.page - 1) * pagination.limit + 1;
  const endItem = startItem === 0 ? 0 : startItem + bukuList.length - 1;
  const displayTotalPages = Math.max(1, pagination.totalPages);

  const modalEndNum = Number(modalConfig.inputHal);

  // UI SAAT LOADING (SKELETON ANIMATION)
  if (loading) {
    return (
      <div className="dashboard-container">
        <div className="header">
          <h2>My Reading Tracker</h2>
          <div className="skeleton-box" style={{ width: '80px', height: '35px', borderRadius: '6px' }}></div>
        </div>

        {/* Skeleton Kotak Pencarian */}
        <div className="skeleton-box" style={{ width: '100%', height: '120px', borderRadius: '12px', marginBottom: '40px' }}></div>

        <h3>Koleksi Buku Saya</h3>
        <ul className="book-grid">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <li key={n} className="skeleton-card">
              <div>
                <div className="skeleton-box" style={{ width: '70%', height: '24px', marginBottom: '8px' }}></div>
                <div className="skeleton-box" style={{ width: '50%', height: '16px', marginBottom: '20px' }}></div>
                <div className="skeleton-box" style={{ width: '90px', height: '22px', borderRadius: '12px', marginBottom: '15px' }}></div>
                <div className="skeleton-box" style={{ width: '100%', height: '10px', borderRadius: '8px', marginBottom: '15px' }}></div>
              </div>
              <div className="skeleton-box" style={{ width: '100%', height: '40px', borderRadius: '8px' }}></div>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  // UI UTAMA (SETELAH LOADING SELESAI)
  return (
    <div className="dashboard-container">

      {modalConfig.isOpen && (
        <div className="modal-overlay">
          <div className="modal-box">
            <h3 className="modal-title">Konfirmasi Buku Baru</h3>
            <p style={{ marginBottom: '20px' }}>
              Atur detail membaca untuk <strong>"{modalConfig.bukuPilihan?.title}"</strong>:
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', marginBottom: '20px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <label style={{ fontSize: '0.9em', fontWeight: 'bold' }}>Mulai dari halaman berapa?</label>
                <input
                  type="number"
                  className="modal-input"
                  value={modalConfig.startHal}
                  min="0"
                  step="1"
                  max={Number.isInteger(modalEndNum) && modalEndNum > 0 ? modalEndNum - 1 : 0}
                  onChange={(e) => setModalConfig((prev) => ({ ...prev, startHal: e.target.value }))}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <label style={{ fontSize: '0.9em', fontWeight: 'bold' }}>Total Halaman Buku:</label>
                <input
                  type="number"
                  className="modal-input"
                  value={modalConfig.inputHal}
                  min="1"
                  step="1"
                  onChange={(e) => setModalConfig((prev) => ({ ...prev, inputHal: e.target.value }))}
                />
              </div>
            </div>

            <div className="modal-actions">
              <button
                className="btn-cancel"
                onClick={() => setModalConfig({ isOpen: false, bukuPilihan: null, inputHal: '300', startHal: '0' })}
              >
                Batal
              </button>
              <button className="btn-confirm" onClick={eksekusiSimpanBuku}>
                Simpan Buku
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal konfirmasi hapus */}
      {isDeleteModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content delete-modal">
            <div className="delete-modal-header">
              <div className="warning-icon-bg">
                <AlertTriangle size={24} color="#ef4444" />
              </div>
              <h3>Hapus Buku?</h3>
            </div>
            <p className="delete-modal-text">
              Apakah Anda yakin ingin menghapus buku ini dari koleksi? Tindakan ini tidak dapat dibatalkan dan data ulasan akan hilang.
            </p>
            <div className="delete-modal-actions">
              <button className="btn-cancel" onClick={cancelHapusBuku}>
                Batal
              </button>
              <button className="btn-confirm-delete" onClick={executeHapusBuku}>
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="header">
        <h2>My Reading Tracker</h2>
        <div className="header-actions">
          <button
            className="btn-theme"
            onClick={() => setIsDarkMode(!isDarkMode)}
            title="Ganti Mode Tampilan"
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            {isDarkMode ? <Sun size={16} /> : <Moon size={16} />}
            {isDarkMode ? 'Terang' : 'Gelap'}
          </button>
          <button className="btn-logout" onClick={handleLogout}>
            <LogOut size={16} /> Logout
          </button>
        </div>
      </div>

      {/* === WIDGET STATISTIK SERVER === */}
      <div className="stats-container">
        <div className="stat-card">
          <span className="stat-value">{totalBukuDisplay}</span>
          <span className="stat-label">Total Buku</span>
        </div>
        <div className="stat-card success">
          <span className="stat-value">{totalTamatDisplay}</span>
          <span className="stat-label">Buku Tamat</span>
        </div>
        <div className="stat-card purple">
          <span className="stat-value">{totalHalamanDisplay}</span>
          <span className="stat-label">Halaman Dibaca</span>
        </div>
        <div
          className="stat-card rating"
          title={
            ratedBooksCount > 0
              ? `Dihitung dari ${ratedBooksCount} buku yang sudah diberi rating`
              : 'Belum ada buku yang diberi rating'
          }
        >
          <span className="stat-value">{avgRatingDisplay}</span>
          <span className="stat-label">
            Rata-rata Rating
          </span>
        </div>
      </div>

      {/* === PANEL TARGET TAHUNAN & GRAFIK BULANAN === */}
      <section className="insights-panel">
        <div className="insights-header">
          <div className="insights-title-group">
            <Target size={18} />
            <h3>Target & Statistik Tahunan ({selectedYear})</h3>
          </div>

          <div className="year-switcher">
            <button
              type="button"
              className="btn-theme year-btn"
              onClick={() => setSelectedYear((y) => Math.max(2000, y - 1))}
              disabled={selectedYear <= 2000 || loadingStats}
              aria-label="Tahun sebelumnya"
            >
              ‹
            </button>
            <span className="year-label">{selectedYear}</span>
            <button
              type="button"
              className="btn-theme year-btn"
              onClick={() => setSelectedYear((y) => Math.min(2100, y + 1))}
              disabled={selectedYear >= 2100 || loadingStats}
              aria-label="Tahun berikutnya"
            >
              ›
            </button>
          </div>
        </div>

        {statsError && (
          <div className="stats-error-banner">
            <span>Statistik server sementara tidak dapat dimuat — menampilkan hitung lokal.</span>
            <button type="button" className="btn-theme" onClick={() => fetchStats(selectedYear)}>
              Coba Lagi
            </button>
          </div>
        )}

        <div className="goal-card-body">
          {!isEditingGoal ? (
            <div className="goal-summary-row">
              <div>
                {currentGoalTarget !== null ? (
                  <>
                    <div className="goal-main-text">
                      <strong>{goalCompleted}</strong> dari <strong>{currentGoalTarget}</strong> buku selesai pada {selectedYear}
                      <span className={`goal-status-badge ${isGoalReached ? 'reached' : ''}`}>
                        {isGoalReached ? 'Target Tercapai!' : `Sisa ${goalRemaining} buku`}
                      </span>
                    </div>
                    <div className="progress-container goal-progress-track">
                      <div
                        className={`progress-fill ${isGoalReached ? 'done' : ''}`}
                        style={{ width: `${goalPercent}%` }}
                      ></div>
                    </div>
                    <div className="goal-meta-text">{goalPercent}% tercapai</div>
                  </>
                ) : (
                  <p className="goal-empty-text">
                    Belum ada target baca tahunan. Kamu sudah menyelesaikan <strong>{goalCompleted}</strong> buku di tahun {selectedYear}.
                  </p>
                )}
              </div>

              <button type="button" className="btn-theme" onClick={handleOpenEditGoal}>
                {currentGoalTarget !== null ? 'Ubah Target' : 'Atur Target'}
              </button>
            </div>
          ) : (
            <form className="goal-edit-form" onSubmit={handleSaveGoal}>
              <input
                type="number"
                className="goal-input"
                min="1"
                max="1000"
                step="1"
                placeholder="Contoh: 24"
                value={goalDraft}
                onChange={(e) => setGoalDraft(e.target.value)}
                disabled={savingGoal}
                autoFocus
              />
              <button type="submit" className="btn-confirm" disabled={savingGoal}>
                {savingGoal ? 'Menyimpan...' : 'Simpan'}
              </button>
              {currentGoalTarget !== null && (
                <button
                  type="button"
                  className="btn-theme"
                  onClick={handleClearGoal}
                  disabled={savingGoal}
                >
                  Hapus Target
                </button>
              )}
              <button
                type="button"
                className="btn-cancel"
                onClick={() => setIsEditingGoal(false)}
                disabled={savingGoal}
              >
                Batal
              </button>
            </form>
          )}
        </div>

        <div className="monthly-chart-section">
          <div className="monthly-chart-header">
            <span className="monthly-chart-title">
              <BarChart3 size={15} /> Buku Tamat per Bulan (UTC)
            </span>
            {loadingStats && <span className="monthly-loading-text">Memperbarui...</span>}
          </div>

          <div className="monthly-chart" role="img" aria-label={`Grafik buku tamat bulanan tahun ${selectedYear}`}>
            {monthlyData.map((item, idx) => {
              const label = MONTH_LABELS[idx];
              const isCurrentMonth = selectedYear === CURRENT_YEAR && item.month === currentMonthUtc;
              const barHeight =
                item.completed > 0 ? Math.max(10, Math.round((item.completed / maxMonthly) * 100)) : 4;

              return (
                <div
                  key={item.month}
                  className="monthly-bar-col"
                  title={`${label} ${selectedYear}: ${item.completed} buku tamat`}
                >
                  <span className="monthly-bar-count">
                    {item.completed > 0 ? item.completed : ''}
                  </span>
                  <div className="monthly-bar-track">
                    <div
                      className={`monthly-bar-fill ${item.completed > 0 ? 'has-value' : ''} ${isCurrentMonth ? 'current' : ''}`}
                      style={{ height: `${barHeight}%` }}
                    ></div>
                  </div>
                  <span className={`monthly-bar-label ${isCurrentMonth ? 'current' : ''}`}>
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* KERANGKA Kolom Pencarian */}
      <div className="search-section">
        <h3 style={{ marginTop: 0 }}>Cari Buku</h3>
        <form className="search-form" onSubmit={handleCariBuku}>
          <input
            type="text"
            className="search-input"
            placeholder="Ketik judul buku (contoh: Atomic Habits)"
            value={queryPencarian}
            onChange={(e) => {
              const value = e.target.value;
              setQueryPencarian(value);
              if (!value.trim()) {
                setLastSearchQuery('');
              }
            }}
          />
          <button type="submit" className="btn-search" disabled={loadingCari}>
            {loadingCari ? 'Mencari...' : 'Cari'}
          </button>
        </form>

        {hasilPencarian.length > 0 && (
          <ul className="search-results">
            {hasilPencarian.map((buku) => (
              <li key={buku.externalId} className="search-result-item">
                <span style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                  {buku.coverUrl ? (
                    <img src={buku.coverUrl} alt="cover" className="book-cover-img" style={{ width: '40px', height: '60px' }} />
                  ) : (
                    <div className="book-cover-placeholder" style={{ width: '40px', height: '60px', fontSize: '1em' }}>
                      <BookOpen size={24} color="var(--text-muted)" />
                    </div>
                  )}
                  <span>
                    <strong style={{ display: 'block', fontSize: '1.1em' }}>{buku.title}</strong>
                    <span style={{ color: 'var(--text-muted)' }}>{buku.author} • {buku.totalPages || '?'} Halaman</span>
                  </span>
                </span>
                <button className="btn-add" onClick={() => handleKlikTambah(buku)}>+ Tambah</button>
              </li>
            ))}
          </ul>
        )}

        {!loadingCari && lastSearchQuery && hasilPencarian.length === 0 && (
          <div className="search-empty-state" role="status">
            <BookOpen size={20} />
            <div>
              <strong>Buku "{lastSearchQuery}" tidak ditemukan</strong>
              <p>Coba periksa ejaan judul atau gunakan kata kunci yang lebih singkat.</p>
            </div>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginTop: '30px', marginBottom: '15px' }}>
        <h3 style={{ margin: 0, color: 'var(--text-heading)' }}>Koleksi Buku Saya</h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.9em', fontWeight: 'bold' }}>
            {pagination.totalCount > 0
              ? `Menampilkan ${startItem}–${endItem} dari ${pagination.totalCount} buku`
              : 'Total: 0 Buku'}
          </span>
          <button
            type="button"
            className="btn-theme"
            onClick={handleExportCsv}
            disabled={loadingExport || totalBukuDisplay === 0}
            title={totalBukuDisplay === 0 ? 'Belum ada buku untuk diekspor' : 'Unduh seluruh koleksi buku sebagai file CSV'}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              opacity: loadingExport || totalBukuDisplay === 0 ? 0.6 : 1,
              cursor: loadingExport || totalBukuDisplay === 0 ? 'not-allowed' : 'pointer',
            }}
          >
            <Download size={16} />
            {loadingExport ? 'Mengekspor...' : 'Export CSV'}
          </button>
        </div>
      </div>

      {/* === TAB STATUS (FILTER SERVER) === */}
      <div className="filter-container">
        <button className={`tab-btn ${filterStatus === 'all' ? 'active' : ''}`} onClick={() => handleFilterChange('all')}>
          Semua
        </button>
        <button className={`tab-btn ${filterStatus === 'unread' ? 'active' : ''}`} onClick={() => handleFilterChange('unread')}>
          Belum Dibaca
        </button>
        <button className={`tab-btn ${filterStatus === 'reading' ? 'active' : ''}`} onClick={() => handleFilterChange('reading')}>
          Sedang Dibaca
        </button>
        <button className={`tab-btn ${filterStatus === 'completed' ? 'active' : ''}`} onClick={() => handleFilterChange('completed')}>
          Selesai
        </button>
      </div>

      {/* === TOOLBAR PENCARIAN KOLEKSI, SORT, & LIMIT === */}
      <div className="collection-toolbar">
        <form className="collection-search-form" onSubmit={handleSubmitCollectionSearch}>
          <Search size={16} className="collection-search-icon" />
          <input
            type="text"
            className="collection-search-input"
            placeholder="Filter judul atau penulis di koleksi..."
            maxLength={200}
            value={collectionQuery}
            onChange={(e) => setCollectionQuery(e.target.value)}
            aria-label="Filter judul atau penulis di koleksi"
          />
          {collectionQuery && (
            <button
              type="button"
              className="collection-search-clear"
              onClick={handleClearCollectionSearch}
              aria-label="Hapus pencarian koleksi"
            >
              <X size={15} />
            </button>
          )}
        </form>

        <div className="collection-controls-group">
          <select
            className="collection-select"
            value={sortBy}
            onChange={handleSortByChange}
            aria-label="Urutkan berdasarkan"
          >
            <option value="id">Terbaru Ditambah</option>
            <option value="title">Judul</option>
            <option value="author">Penulis</option>
            <option value="currentPage">Halaman Saat Ini</option>
            <option value="rating">Rating</option>
            <option value="startedAt">Tanggal Mulai</option>
            <option value="completedAt">Tanggal Selesai</option>
          </select>

          <button
            type="button"
            className="btn-theme collection-order-btn"
            onClick={handleToggleOrder}
            title="Ubah arah urutan"
          >
            {order === 'asc' ? 'Naik ↑' : 'Turun ↓'}
          </button>

          <select
            className="collection-select"
            value={limit}
            onChange={handleLimitChange}
            aria-label="Jumlah buku per halaman"
          >
            {LIMIT_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt} / hal
              </option>
            ))}
          </select>
        </div>
      </div>

      {booksError && (
        <div className="stats-error-banner">
          <span>Gagal memuat daftar buku dari server.</span>
          <button type="button" className="btn-theme" onClick={() => fetchBooks()}>
            Coba Lagi
          </button>
        </div>
      )}

      {loadingBooks && (
        <div className="collection-loading-text">Memperbarui daftar buku...</div>
      )}

      {bukuTampil.length === 0 && !loadingBooks ? (
        <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '40px', background: 'var(--bg-section)', borderRadius: '12px' }}>
          <p style={{ marginTop: 0, marginBottom: isFilteringCollection ? '14px' : 0 }}>
            {appliedQuery && filterStatus !== 'all'
              ? `Tidak ada buku "${terjemahkanStatus(filterStatus)}" yang cocok dengan pencarian "${appliedQuery}".`
              : appliedQuery
                ? `Tidak ada buku yang cocok dengan pencarian "${appliedQuery}".`
                : filterStatus !== 'all'
                  ? `Tidak ada buku dengan status "${terjemahkanStatus(filterStatus)}" saat ini.`
                  : 'Belum ada buku di rak Anda. Mulai cari dan tambahkan buku pertama Anda!'}
          </p>
          {isFilteringCollection && (
            <button type="button" className="btn-theme" onClick={handleResetCollectionFilters}>
              Reset Filter
            </button>
          )}
        </div>
      ) : (
        <ul className={`book-grid ${loadingBooks ? 'is-loading' : ''}`}>
          {bukuTampil.map((buku, index) => {
            const persentase = buku.endPage > 0 ? Math.round(((buku.currentPage || 0) / buku.endPage) * 100) : 0;
            const nilaiInputHalaman = pageDrafts[buku.id] ?? String(buku.currentPage ?? 0);

            return (
              <li key={buku.id} className="book-card" style={{ animationDelay: `${index * 0.05}s` }}>
                <div>
                  <div className="book-card-body">
                    {buku.coverUrl ? (
                      <img src={buku.coverUrl} alt={buku.title} className="book-cover-img" />
                    ) : (
                      <div className="book-cover-placeholder">📖</div>
                    )}

                    <div className="book-info">
                      <div className="book-header" style={{ marginBottom: 0 }}>
                        <div>
                          <h4 className="book-title">{buku.title}</h4>
                          <p className="book-author">{buku.author}</p>
                          {(buku.startedAt || buku.completedAt) && (
                            <div style={{ fontSize: '0.75em', color: 'var(--text-muted)', marginTop: '6px', lineHeight: '1.4' }}>
                              {buku.startedAt && <div>Mulai: {formatTanggal(buku.startedAt)}</div>}
                              {buku.completedAt && <div>Selesai: {formatTanggal(buku.completedAt)}</div>}
                            </div>
                          )}
                        </div>
                        <button className="btn-delete" title="Hapus Buku" onClick={() => handleHapusBuku(buku.id)}>
                          <Trash2 size={18} />
                        </button>
                      </div>
                      <span className={`badge ${buku.status}`}>
                        {terjemahkanStatus(buku.status)}
                      </span>
                    </div>
                  </div>

                  <div className="progress-container">
                    <div className={`progress-fill ${buku.status === 'completed' ? 'done' : ''}`} style={{ width: `${persentase}%` }}></div>
                  </div>
                  <div style={{ textAlign: 'right', fontSize: '0.8em', color: 'var(--text-muted)', marginBottom: '15px' }}>
                    {persentase}% Selesai
                  </div>
                </div>

                <div className="book-controls">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input
                      type="number"
                      className="page-input"
                      min={buku.startPage || 0}
                      max={buku.endPage > 0 ? buku.endPage : undefined}
                      step="1"
                      value={nilaiInputHalaman}
                      onChange={(e) => {
                        const value = e.target.value;
                        setPageDrafts((prev) => ({ ...prev, [buku.id]: value }));
                      }}
                      onBlur={() => {
                        if (skipBlurBookIdRef.current === buku.id) {
                          skipBlurBookIdRef.current = null;
                          return;
                        }
                        handleCommitProgres(buku);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          e.currentTarget.blur();
                        } else if (e.key === 'Escape') {
                          skipBlurBookIdRef.current = buku.id;
                          clearPageDraft(buku.id);
                          e.currentTarget.blur();
                        }
                      }}
                    />
                    <span style={{ fontSize: '0.9em', color: 'var(--text-muted)' }}>/ {buku.endPage || '?'} hal</span>
                  </div>

                  {buku.status !== 'completed' && buku.endPage > 0 && (
                    <button
                      className="btn-done"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleUpdateProgres(buku, buku.endPage)}
                    >
                      <CheckCircle size={16} /> Selesai
                    </button>
                  )}
                </div>

                {/* Fitur Rating dan Ulasan (Hanya muncul jika buku tamat) */}
                {buku.status === 'completed' && (
                  <div className="review-container">
                    <div className="star-rating">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          size={20}
                          fill={(buku.rating || 0) >= star ? "#fbbf24" : "none"}
                          color={(buku.rating || 0) >= star ? "#fbbf24" : "var(--border-color)"}
                          onClick={() => handleUpdateReview(buku.id, { rating: Number(star) })}
                          className="star-icon"
                        />
                      ))}
                    </div>
                    <textarea
                      className="review-input"
                      placeholder="Bagaimana pendapat Anda tentang buku ini?..."
                      maxLength={2000}
                      defaultValue={buku.review || ''}
                      onBlur={(e) => {
                        const newReview = e.target.value;
                        if (newReview.trim() === (buku.review || '').trim()) return;
                        handleUpdateReview(buku.id, { review: newReview });
                      }}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* === KONTROL PAGINATION (6 HEADER X-*) === */}
      {pagination.totalCount > 0 && (
        <div className="pagination-bar">
          <span className="pagination-info">
            Halaman <strong>{pagination.page}</strong> dari <strong>{displayTotalPages}</strong>
            {' · '}Total <strong>{pagination.totalCount}</strong> buku
          </span>

          <div className="pagination-actions">
            <button
              type="button"
              className="btn-theme pagination-btn"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={!pagination.hasPrevPage || loadingBooks}
            >
              <ChevronLeft size={16} /> Sebelumnya
            </button>
            <button
              type="button"
              className="btn-theme pagination-btn"
              onClick={() => setPage((p) => p + 1)}
              disabled={!pagination.hasNextPage || loadingBooks}
            >
              Berikutnya <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast-container">
          <div className={`toast ${toast.type}`}>
            {toast.type === 'success' ? '' : toast.type === 'error' ? '' : ''}
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
}

export default Dashboard;