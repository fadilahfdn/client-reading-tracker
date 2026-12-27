// src/components/Dashboard.jsx
import { useState, useEffect, useRef, useCallback } from 'react';
const API_URL = import.meta.env.VITE_API_URL || "https://reading-tracker-api-8jpa.onrender.com";
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { Trash2, Sun, Moon, LogOut, CheckCircle, BookOpen, Star, AlertTriangle, Download } from 'lucide-react';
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

function Dashboard() {
  const [bukuList, setBukuList] = useState([]);
  const [loading, setLoading] = useState(true);

  const [queryPencarian, setQueryPencarian] = useState('');
  const [hasilPencarian, setHasilPencarian] = useState([]);
  const [loadingCari, setLoadingCari] = useState(false);
  const [loadingExport, setLoadingExport] = useState(false);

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

  const [isDarkMode, setIsDarkMode] = useState(() => {
    return localStorage.getItem('theme') === 'dark';
  });

  const navigate = useNavigate();
  const toastTimerRef = useRef(null);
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

  useEffect(() => {
    // Mengambil token dari Local Storage
    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/login');
      return;
    }

    // Fungsi untuk mengambil data buku pengguna dari backend
    const fetchBuku = async () => {
      try {
        const response = await axios.get(`${API_URL}/books`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        setBukuList(Array.isArray(response.data) ? response.data : []);
      } catch (error) {
        if (error.response && error.response.status === 401) {
          localStorage.removeItem('token');
          navigate('/login');
        } else {
          showToast(error.response?.data?.message || "Gagal mengambil daftar buku.", "error");
        }
      } finally {
        setLoading(false);
      }
    };

    fetchBuku();
  }, [navigate, showToast]);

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
    const token = localStorage.getItem('token');

    try {
      // Menembak ke backend dengan query param yang otomatis di-encode Axios
      const response = await axios.get(`${API_URL}/books/search`, {
        params: { title: trimmedQuery },
        headers: { Authorization: `Bearer ${token}` }
      });

      setHasilPencarian(response.data.results || []);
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
      const response = await axios.post(`${API_URL}/books`, dataBukuBaru, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setBukuList((prev) => [...prev, response.data]);
      setHasilPencarian([]);
      setQueryPencarian('');
      setModalConfig({ isOpen: false, bukuPilihan: null, inputHal: '300', startHal: '0' });

      // Jika tab saat ini bukan "Semua" atau "Belum Dibaca", pindahkan otomatis
      if (filterStatus !== 'all' && filterStatus !== 'unread') {
        setFilterStatus('unread');
      }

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
      setBukuList((prev) => prev.filter((b) => b.id !== bookToDelete));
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

      setBukuList((prev) =>
        prev.map((item) => (item.id === buku.id ? updatedBook : item))
      );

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
      setBukuList((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          return {
            ...item,
            ...(Object.prototype.hasOwnProperty.call(payload, 'rating') ? { rating: updatedBook.rating } : {}),
            ...(Object.prototype.hasOwnProperty.call(payload, 'review') ? { review: updatedBook.review } : {}),
          };
        })
      );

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

  // Kalkulasi statistik
  const totalBukuTersimpan = bukuList.length;
  const totalBukuTamat = bukuList.filter((buku) => buku.status === 'completed').length;
  const totalHalamanDibaca = bukuList.reduce((akumulator, buku) => akumulator + (buku.currentPage || 0), 0);

  // Mengambil bukuList, lalu menyaringnya berdasarkan Tab yang sedang diklik
  const bukuTampil = bukuList.filter((buku) => {
    if (filterStatus === 'all') return true;
    return buku.status === filterStatus;
  });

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

      {/* KERANGKA WIDGET STATISTIK */}
      <div className="stats-container">
        <div className="stat-card">
          <span className="stat-value">{totalBukuTersimpan}</span>
          <span className="stat-label">Total Buku</span>
        </div>
        <div className="stat-card success">
          <span className="stat-value">{totalBukuTamat}</span>
          <span className="stat-label">Buku Tamat</span>
        </div>
        <div className="stat-card purple">
          <span className="stat-value">{totalHalamanDibaca}</span>
          <span className="stat-label">Halaman Dibaca</span>
        </div>
      </div>

      {/* KERANGKA Kolom Pencarian */}
      <div className="search-section">
        <h3 style={{ marginTop: 0 }}>Cari Buku</h3>
        <form className="search-form" onSubmit={handleCariBuku}>
          <input
            type="text"
            className="search-input"
            placeholder="Ketik judul buku (contoh: Atomic Habits)"
            value={queryPencarian}
            onChange={(e) => setQueryPencarian(e.target.value)}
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
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginTop: '30px', marginBottom: '15px' }}>
        <h3 style={{ margin: 0, color: 'var(--text-heading)' }}>Koleksi Buku Saya</h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.9em', fontWeight: 'bold' }}>
            Total: {bukuTampil.length} Buku
          </span>
          <button
            type="button"
            className="btn-theme"
            onClick={handleExportCsv}
            disabled={loadingExport || totalBukuTersimpan === 0}
            title={totalBukuTersimpan === 0 ? 'Belum ada buku untuk diekspor' : 'Unduh seluruh koleksi buku sebagai file CSV'}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              opacity: loadingExport || totalBukuTersimpan === 0 ? 0.6 : 1,
              cursor: loadingExport || totalBukuTersimpan === 0 ? 'not-allowed' : 'pointer',
            }}
          >
            <Download size={16} />
            {loadingExport ? 'Mengekspor...' : 'Export CSV'}
          </button>
        </div>
      </div>

      <div className="filter-container">
        <button className={`tab-btn ${filterStatus === 'all' ? 'active' : ''}`} onClick={() => setFilterStatus('all')}>
          Semua
        </button>
        <button className={`tab-btn ${filterStatus === 'unread' ? 'active' : ''}`} onClick={() => setFilterStatus('unread')}>
          Belum Dibaca
        </button>
        <button className={`tab-btn ${filterStatus === 'reading' ? 'active' : ''}`} onClick={() => setFilterStatus('reading')}>
          Sedang Dibaca
        </button>
        <button className={`tab-btn ${filterStatus === 'completed' ? 'active' : ''}`} onClick={() => setFilterStatus('completed')}>
          Selesai
        </button>
      </div>

      {bukuTampil.length === 0 ? (
        <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '40px', background: 'var(--bg-section)', borderRadius: '12px' }}>
          {filterStatus === 'all'
            ? "Belum ada buku di rak Anda. Mulai cari dan tambahkan buku pertama Anda!"
            : `Tidak ada buku dengan status "${terjemahkanStatus(filterStatus)}" saat ini.`}
        </p>
      ) : (
        <ul className="book-grid">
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