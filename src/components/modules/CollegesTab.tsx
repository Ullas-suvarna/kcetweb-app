import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Plus,
  Search,
  Edit3,
  Trash2,
  Upload,
  Bell,
  X,
  Save,
  Sliders,
  ListChecks,
  Link2,
  Image as ImageIcon,
  CheckCircle2,
} from 'lucide-react';
import { useAdminData } from '../../context/AdminDataContext';
import {
  College,
  BranchCutoff,
  CollegeType,
  NaacGrade,
  CollegeRecommendationControlConfig,
  AdminCustomControlButton,
  CUTOFF_CATEGORIES,
  DEMANDED_BRANCHES,
  KARNATAKA_DISTRICTS,
} from '../../types';

// Image resize + Base64 compression matching Android ImageUtils.uriToBase64(maxDimension=1000, quality=80)
function compressImageToBase64(file: File, maxDim = 1000, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

const PORTAL_TOGGLE_ITEMS: {
  key: keyof CollegeRecommendationControlConfig;
  title: string;
  desc: string;
}[] = [
  { key: 'showRankRangeDropdown', title: 'Rank Range Dropdown', desc: 'Show KCET rank selector' },
  { key: 'showCategoryDropdown', title: 'Category Dropdown', desc: 'Show category selector' },
  { key: 'showBranchFilterDropdown', title: 'Preferred Branch Dropdown', desc: 'Show branch filter selector' },
  { key: 'showFiltersButton', title: 'Filters Button', desc: 'Show advanced Filters dialog trigger' },
  { key: 'showFindButton', title: 'Find Colleges Button', desc: 'Show primary Find Recommended button' },
  { key: 'showDistrictFilter', title: 'District Filter Chips', desc: 'Show District options in Filter modal' },
  { key: 'showCollegeTypeFilter', title: 'College Type Filter Chips', desc: 'Show College Type options in Filter modal' },
  { key: 'showHostelFilter', title: 'Hostel Required Switch', desc: 'Show Hostel switch in Filter modal' },
  { key: 'showNirfFilter', title: 'NIRF Top 100 Switch', desc: 'Show NIRF toggle in Filter modal' },
  { key: 'showHistoryButton', title: 'History Button', desc: 'Top bar recommendation history button' },
  { key: 'showCompareButton', title: 'Compare Button', desc: 'Compare button on cards & top bar' },
  { key: 'showShareButton', title: 'Share Results Button', desc: 'Share recommendations button' },
  { key: 'showFavoriteButton', title: 'Favorite Heart Button', desc: 'Save college favorite button' },
  { key: 'showViewDetailsButton', title: 'View Details Button', desc: 'Open college details modal button' },
  { key: 'showMapsButton', title: 'Google Maps Button', desc: 'Maps button inside College Details modal' },
  { key: 'showWebsiteButton', title: 'Official Website Button', desc: 'Website button inside College Details modal' },
  { key: 'showAdmissionChanceBadge', title: 'Admission Chance Badge', desc: 'Top probability badge on college cards' },
  { key: 'showAiExplanationBox', title: 'Match Explanation Box', desc: 'Cutoff comparison note inside cards' },
  { key: 'showPlacementStats', title: 'Placement Stats Row', desc: 'Avg/Highest package & placement %' },
  { key: 'showFeeBreakdown', title: 'Fee Breakdown Row', desc: 'Tuition + Hostel fee display row' },
];

export const CollegesTab: React.FC = () => {
  const {
    colleges,
    cutoffs,
    saveCollege,
    deleteCollege,
    saveCutoff,
    deleteCutoff,
    sendBroadcast,
    collegeRecControl,
    saveCollegeRecControl,
    notifySuccess,
    notifyError,
    requestConfirm,
  } = useAdminData();

  const [subTab, setSubTab] = useState<'colleges' | 'buttons' | 'options'>('colleges');

  // ============================================================
  // SUB-TAB 1: Colleges Form & Directory
  // ============================================================
  const [editingId, setEditingId] = useState<string | null>(null);
  const [collegeName, setCollegeName] = useState('');
  const [collegeCode, setCollegeCode] = useState('');
  const [district, setDistrict] = useState('');
  const [collegeType, setCollegeType] = useState<string>('');
  const [tuitionFee, setTuitionFee] = useState<string>('');
  const [naacGrade, setNaacGrade] = useState<string>('');
  const [nirfRank, setNirfRank] = useState<string>('');
  const [avgPkg, setAvgPkg] = useState<string>('');
  const [highPkg, setHighPkg] = useState<string>('');
  const [placedPct, setPlacedPct] = useState<string>('');
  const [primaryCutoffRank, setPrimaryCutoffRank] = useState<string>('');
  const [primaryCategory, setPrimaryCategory] = useState<string>('GM');
  const [hasHostel, setHasHostel] = useState<boolean>(false);
  const [hostelFee, setHostelFee] = useState<string>('0');
  const [rating, setRating] = useState<string>('');
  const [topRecruiters, setTopRecruiters] = useState<string>('');
  const [websiteUrl, setWebsiteUrl] = useState<string>('');
  const [mapQuery, setMapQuery] = useState<string>('');
  const [imageResUrl, setImageResUrl] = useState<string>('');
  const [notifyOnSave, setNotifyOnSave] = useState<boolean>(true);
  const [isSavingCollege, setIsSavingCollege] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const districtOptions = useMemo(() => {
    const configured = (collegeRecControl.districts || [])
      .map((d) => d.trim())
      .filter(Boolean);
    const source = configured.length > 0 ? configured : [...KARNATAKA_DISTRICTS];
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const d of source) {
      const key = d.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(d);
      }
    }
    return unique;
  }, [collegeRecControl.districts]);

  const isCustomConfiguredDistricts = (collegeRecControl.districts || []).some((d) => d.trim().length > 0);
  const districtSelectValue = useMemo(() => {
    const trimmed = district.trim();
    if (!trimmed) return '';
    const match = districtOptions.find((d) => d.toLowerCase() === trimmed.toLowerCase());
    return match ?? trimmed;
  }, [district, districtOptions]);
  const hasCurrentDistrictInOptions =
    districtSelectValue !== '' &&
    districtOptions.some((d) => d.toLowerCase() === districtSelectValue.toLowerCase());

  const DEFAULT_COLLEGE_TYPES: string[] = [
    'Autonomous',
    'Government',
    'Private',
    'Deemed University',
    'Private University',
  ];

  const collegeTypeOptions = useMemo(() => {
    const configured = (collegeRecControl.collegeTypes || [])
      .map((t) => t.trim())
      .filter(Boolean);
    const source = configured.length > 0 ? configured : DEFAULT_COLLEGE_TYPES;
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const t of source) {
      const key = t.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(t);
      }
    }
    return unique;
  }, [collegeRecControl.collegeTypes]);

  const isCustomConfiguredCollegeTypes = (collegeRecControl.collegeTypes || []).some((t) => t.trim().length > 0);
  const collegeTypeSelectValue = useMemo(() => {
    const trimmed = collegeType.trim();
    if (!trimmed) return '';
    const match = collegeTypeOptions.find((t) => t.toLowerCase() === trimmed.toLowerCase());
    return match ?? trimmed;
  }, [collegeType, collegeTypeOptions]);
  const hasCurrentCollegeTypeInOptions =
    collegeTypeSelectValue !== '' &&
    collegeTypeOptions.some((t) => t.toLowerCase() === collegeTypeSelectValue.toLowerCase());

  const bannerInputRef = useRef<HTMLInputElement | null>(null);

  // Edit Cutoffs Modal
  const [cutoffModalCollege, setCutoffModalCollege] = useState<College | null>(null);
  const [modalBranchCode, setModalBranchCode] = useState('CSE');
  const [modalBranchName, setModalBranchName] = useState('Computer Science & Engineering');
  const [modalCategoryRanks, setModalCategoryRanks] = useState<Record<string, string>>({
    GM: '',
    '2A': '',
    '2B': '',
    '3A': '',
    '3B': '',
    SC: '',
    ST: '',
  });

  const resetCollegeForm = () => {
    setEditingId(null);
    setCollegeName('');
    setCollegeCode('');
    setDistrict('');
    setCollegeType('');
    setTuitionFee('');
    setNaacGrade('');
    setNirfRank('');
    setAvgPkg('');
    setHighPkg('');
    setPlacedPct('');
    setPrimaryCutoffRank('');
    setPrimaryCategory('GM');
    setHasHostel(false);
    setHostelFee('0');
    setRating('');
    setTopRecruiters('');
    setWebsiteUrl('');
    setMapQuery('');
    setImageResUrl('');
  };

  const handleLoadCollegeForEdit = (c: College) => {
    setEditingId(c.id);
    setCollegeName(c.name || '');
    setCollegeCode(c.code || '');
    setDistrict(c.district || '');
    setCollegeType(c.collegeType || '');
    setTuitionFee(c.tuitionFeePerYear ? String(c.tuitionFeePerYear) : '');
    setNaacGrade(c.naacGrade || '');
    setNirfRank(c.nirfRank ? String(c.nirfRank) : '');
    setAvgPkg(c.avgPackageLpa ? String(c.avgPackageLpa) : '');
    setHighPkg(c.highestPackageLpa ? String(c.highestPackageLpa) : '');
    setPlacedPct(c.placementPercentage ? String(c.placementPercentage) : '');
    setPrimaryCutoffRank(c.cutoffRank ? String(c.cutoffRank) : '');
    setPrimaryCategory('GM');
    setHasHostel(Boolean(c.hasHostel));
    setHostelFee(c.hostelFeePerYear ? String(c.hostelFeePerYear) : '0');
    setRating(c.studentRating ? String(c.studentRating) : '');
    setTopRecruiters((c.topRecruiters || []).join(', '));
    setWebsiteUrl(c.websiteUrl || '');
    setMapQuery(c.mapLocationQuery || '');
    setImageResUrl(c.imageResUrl || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveCollege = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collegeName.trim()) {
      notifyError('College Name is required.');
      return;
    }
    setIsSavingCollege(true);
    const finalId = editingId || `col_${Date.now()}`;
    const cutoffVal = parseInt(primaryCutoffRank || '0', 10) || 0;

    const collegeObj: College = {
      id: finalId,
      name: collegeName.trim(),
      code: collegeCode.trim().toUpperCase(),
      district: district.trim(),
      collegeType: (collegeType.trim() || 'Private') as CollegeType,
      imageResUrl: imageResUrl.trim(),
      logoResUrl: '',
      naacGrade: (naacGrade.trim() || 'A') as NaacGrade,
      nirfRank: parseInt(nirfRank || '0', 10) || 0,
      tuitionFeePerYear: parseInt(tuitionFee || '0', 10) || 0,
      hostelFeePerYear: hasHostel ? parseInt(hostelFee || '0', 10) || 0 : 0,
      highestPackageLpa: parseFloat(highPkg || '0') || 0,
      avgPackageLpa: parseFloat(avgPkg || '0') || 0,
      placementPercentage: parseInt(placedPct || '0', 10) || 0,
      topRecruiters: topRecruiters
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      studentRating: parseFloat(rating || '0') || 0,
      hasHostel,
      websiteUrl: websiteUrl.trim(),
      mapLocationQuery: mapQuery.trim() || `${collegeName.trim()} ${district.trim()}`.trim(),
      distanceKmFromBlr: 0,
      brochureUrl: '',
      cutoffRank: cutoffVal,
    };

    await saveCollege(collegeObj);

    // Matching Android: if primary cutoffRank > 0, save branch_cutoffs/{collegeId}_ALL
    if (cutoffVal > 0) {
      await saveCutoff({
        id: `${finalId}_ALL`,
        collegeId: finalId,
        branchCode: 'ALL',
        branchName: 'All Branches',
        categoryCutoffs: {
          [primaryCategory.toUpperCase().trim() || 'GM']: cutoffVal,
        },
      });
    }

    if (notifyOnSave) {
      await sendBroadcast({
        title: `🏛️ College Recommendation Updated: ${collegeObj.name}`,
        message: `Updated ${collegeObj.name} (${collegeObj.district || 'Karnataka'}) cutoffs & details in College Recommendation.`,
        type: 'COUNSELLING',
        targetUserId: 'ALL',
        targetUserEmail: '',
        actionType: 'NAV_AI_RECOMMENDATION',
      });
    }

    setIsSavingCollege(false);
    notifySuccess(
      editingId ? `Updated "${collegeObj.name}" in Firebase.` : `Saved "${collegeObj.name}" to Firebase.`,
      editingId ? 'College Updated' : 'College Saved'
    );
    resetCollegeForm();
  };

  const handleNotifyAllRecommendation = async () => {
    await sendBroadcast({
      title: '🏛️ College Recommendation Cutoffs Updated',
      message: 'New KCET college cutoffs, rankings & recommendations are now live. Check your personalized college matches!',
      type: 'COUNSELLING',
      targetUserId: 'ALL',
      targetUserEmail: '',
      actionType: 'NAV_AI_RECOMMENDATION',
    });
    notifySuccess('Push alert sent to all students!', 'Notification Sent');
  };

  // Cutoff Modal Helpers
  const openCutoffModal = (col: College) => {
    setCutoffModalCollege(col);
    const existing = cutoffs.find((c) => c.collegeId === col.id);
    if (existing) {
      setModalBranchCode(existing.branchCode);
      setModalBranchName(existing.branchName);
      setModalCategoryRanks({
        GM: existing.categoryCutoffs?.GM ? String(existing.categoryCutoffs.GM) : '',
        '2A': existing.categoryCutoffs?.['2A'] ? String(existing.categoryCutoffs['2A']) : '',
        '2B': existing.categoryCutoffs?.['2B'] ? String(existing.categoryCutoffs['2B']) : '',
        '3A': existing.categoryCutoffs?.['3A'] ? String(existing.categoryCutoffs['3A']) : '',
        '3B': existing.categoryCutoffs?.['3B'] ? String(existing.categoryCutoffs['3B']) : '',
        SC: existing.categoryCutoffs?.SC ? String(existing.categoryCutoffs.SC) : '',
        ST: existing.categoryCutoffs?.ST ? String(existing.categoryCutoffs.ST) : '',
      });
    } else {
      setModalBranchCode('CSE');
      setModalBranchName('Computer Science & Engineering');
      setModalCategoryRanks({
        GM: col.cutoffRank ? String(col.cutoffRank) : '',
        '2A': '',
        '2B': '',
        '3A': '',
        '3B': '',
        SC: '',
        ST: '',
      });
    }
  };

  const handleBranchCodeChange = (code: string) => {
    const clean = code.toUpperCase();
    setModalBranchCode(clean);
    const known = DEMANDED_BRANCHES.find((b) => b.code === clean);
    if (known) setModalBranchName(known.name);
    if (cutoffModalCollege) {
      const existing = cutoffs.find(
        (c) => c.collegeId === cutoffModalCollege.id && c.branchCode.toUpperCase() === clean
      );
      if (existing) {
        setModalBranchName(existing.branchName || known?.name || clean);
        setModalCategoryRanks({
          GM: existing.categoryCutoffs?.GM ? String(existing.categoryCutoffs.GM) : '',
          '2A': existing.categoryCutoffs?.['2A'] ? String(existing.categoryCutoffs['2A']) : '',
          '2B': existing.categoryCutoffs?.['2B'] ? String(existing.categoryCutoffs['2B']) : '',
          '3A': existing.categoryCutoffs?.['3A'] ? String(existing.categoryCutoffs['3A']) : '',
          '3B': existing.categoryCutoffs?.['3B'] ? String(existing.categoryCutoffs['3B']) : '',
          SC: existing.categoryCutoffs?.SC ? String(existing.categoryCutoffs.SC) : '',
          ST: existing.categoryCutoffs?.ST ? String(existing.categoryCutoffs.ST) : '',
        });
      }
    }
  };

  const handleSaveBranchCutoff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cutoffModalCollege) return;
    const cleanBranch = modalBranchCode.toUpperCase().trim() || 'ALL';
    const catMap: Record<string, number> = {};
    CUTOFF_CATEGORIES.forEach((cat) => {
      const val = parseInt(modalCategoryRanks[cat] || '0', 10);
      if (val > 0) catMap[cat] = val;
    });

    await saveCutoff({
      id: `${cutoffModalCollege.id}_${cleanBranch}`,
      collegeId: cutoffModalCollege.id,
      branchCode: cleanBranch,
      branchName: modalBranchName.trim() || cleanBranch,
      categoryCutoffs: catMap,
    });
    notifySuccess(`Saved ${cleanBranch} cutoffs for ${cutoffModalCollege.name}.`, 'Cutoffs Updated');
  };

  // ============================================================
  // SUB-TAB 2: Buttons & UI Header/Access Controls State
  // ============================================================
  const [headerForm, setHeaderForm] = useState({
    disabledMessage: collegeRecControl.disabledMessage,
    headerTitle: collegeRecControl.headerTitle,
    headerSubtitle: collegeRecControl.headerSubtitle,
    badgeText: collegeRecControl.badgeText,
    adminBannerText: collegeRecControl.adminBannerText,
  });
  const [isSavingHeader, setIsSavingHeader] = useState(false);

  useEffect(() => {
    setHeaderForm({
      disabledMessage: collegeRecControl.disabledMessage || '',
      headerTitle: collegeRecControl.headerTitle || 'College Recommendation',
      headerSubtitle: collegeRecControl.headerSubtitle || 'Admin Managed Rank & Cutoff Analyzer',
      badgeText: collegeRecControl.badgeText || 'LIVE',
      adminBannerText: collegeRecControl.adminBannerText || '',
    });
  }, [collegeRecControl]);

  const handleToggleControlKey = async (key: keyof CollegeRecommendationControlConfig, val: boolean) => {
    await saveCollegeRecControl({ ...collegeRecControl, [key]: val });
  };

  const handleSetAllSwitches = async (val: boolean) => {
    const next: CollegeRecommendationControlConfig = { ...collegeRecControl };
    PORTAL_TOGGLE_ITEMS.forEach((item) => {
      (next as any)[item.key] = val;
    });
    await saveCollegeRecControl(next);
    notifySuccess(val ? 'All Student Portal switches turned ON.' : 'All Student Portal switches turned OFF.');
  };

  const handleSaveHeaderSettings = async () => {
    setIsSavingHeader(true);
    const ok = await saveCollegeRecControl({
      ...collegeRecControl,
      disabledMessage: headerForm.disabledMessage.trim() || 'College Recommendation is currently paused by Admin.',
      headerTitle: headerForm.headerTitle.trim() || 'College Recommendation',
      headerSubtitle: headerForm.headerSubtitle.trim() || 'Admin Managed Rank & Cutoff Analyzer',
      badgeText: headerForm.badgeText.trim() || 'LIVE',
      adminBannerText: headerForm.adminBannerText.trim(),
    });
    setIsSavingHeader(false);
    if (ok) notifySuccess('Header & Access settings saved to Firebase!', 'Settings Saved');
  };

  // ============================================================
  // SUB-TAB 3: Options & Custom Buttons State
  // ============================================================
  const [newRankLabel, setNewRankLabel] = useState('');
  const [newRankNum, setNewRankNum] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newBranch, setNewBranch] = useState('');
  const [newDistrict, setNewDistrict] = useState('');
  const [newCollegeType, setNewCollegeType] = useState('');

  const [customEmoji, setCustomEmoji] = useState('🔗');
  const [customLabel, setCustomLabel] = useState('');
  const [customActionType, setCustomActionType] = useState<string>('OPEN_URL');
  const [customTarget, setCustomTarget] = useState('');

  const filteredColleges = colleges.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (c.name || '').toLowerCase().includes(q) ||
      (c.code || '').toLowerCase().includes(q) ||
      (c.district || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5 pb-10 max-w-5xl mx-auto">
      {/* Header Card */}
      <div className="bg-teal-50/60 border border-teal-200 rounded-2xl p-5 space-y-1">
        <h2 className="text-lg font-extrabold text-teal-950 flex items-center gap-2">
          <Building2 className="w-5 h-5 text-teal-700" />
          <span>College Recommendation Admin Center</span>
        </h2>
        <p className="text-xs font-semibold text-teal-800/80">
          Completely isolated from Branch Explorer. Manage colleges, cutoffs, all Student Portal buttons, filters, dropdown options, and custom actions live.
        </p>
      </div>

      {/* 3 Sub-Tabs */}
      <div className="grid grid-cols-3 bg-white rounded-2xl border border-slate-200 p-1 shadow-sm">
        <button
          type="button"
          onClick={() => setSubTab('colleges')}
          className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
            subTab === 'colleges'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-teal-800 hover:bg-slate-50'
          }`}
        >
          Colleges ({colleges.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('buttons')}
          className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
            subTab === 'buttons'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-teal-800 hover:bg-slate-50'
          }`}
        >
          Buttons &amp; UI
        </button>
        <button
          type="button"
          onClick={() => setSubTab('options')}
          className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
            subTab === 'options'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-teal-800 hover:bg-slate-50'
          }`}
        >
          Options &amp; Custom
        </button>
      </div>

      {/* ============================================================ */}
      {/* SUB-TAB 1: COLLEGES & CUTOFFS                                */}
      {/* ============================================================ */}
      {subTab === 'colleges' && (
        <div className="space-y-5">
          {/* Add / Edit Recommendation College Form */}
          <form
            onSubmit={handleSaveCollege}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Plus className="w-4 h-4 text-teal-600" />
                <span>{editingId ? 'Edit Recommendation College' : 'Add Recommendation College'}</span>
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={resetCollegeForm}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">College Name *</label>
              <input
                type="text"
                required
                value={collegeName}
                onChange={(e) => setCollegeName(e.target.value)}
                placeholder="College Name *"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">College Code</label>
                <input
                  type="text"
                  value={collegeCode}
                  onChange={(e) => setCollegeCode(e.target.value)}
                  placeholder="e.g. E001"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">District / Location</label>
                <select
                  value={districtSelectValue}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  <option value="">Select District / Location</option>
                  {!hasCurrentDistrictInOptions && districtSelectValue && (
                    <option value={districtSelectValue}>
                      {districtSelectValue} (Current)
                    </option>
                  )}
                  {districtOptions.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] font-semibold text-slate-400 mt-1">
                  {isCustomConfiguredDistricts
                    ? 'Synced with app District Filter (Options & Custom → Districts).'
                    : 'Showing Karnataka districts. Customize in Options & Custom → Districts.'}
                </p>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">College Type</label>
                <select
                  value={collegeTypeSelectValue}
                  onChange={(e) => setCollegeType(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  <option value="">Select College Type</option>
                  {!hasCurrentCollegeTypeInOptions && collegeTypeSelectValue && (
                    <option value={collegeTypeSelectValue}>
                      {collegeTypeSelectValue} (Current)
                    </option>
                  )}
                  {collegeTypeOptions.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] font-semibold text-slate-400 mt-1">
                  {isCustomConfiguredCollegeTypes
                    ? 'Synced with app College Type Filter (Options & Custom → College Types).'
                    : 'Showing default college types. Customize in Options & Custom → College Types.'}
                </p>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Tuition Fee (₹/yr)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={tuitionFee}
                  onChange={(e) => setTuitionFee(e.target.value.replace(/\D/g, ''))}
                  placeholder="e.g. 115000"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">NAAC Grade</label>
                <input
                  type="text"
                  value={naacGrade}
                  onChange={(e) => setNaacGrade(e.target.value)}
                  placeholder="e.g. A++"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">NIRF Rank</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={nirfRank}
                  onChange={(e) => setNirfRank(e.target.value.replace(/\D/g, ''))}
                  placeholder="e.g. 135"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Avg Pkg (LPA)</label>
                <input
                  type="text"
                  value={avgPkg}
                  onChange={(e) => setAvgPkg(e.target.value)}
                  placeholder="12.5"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">High Pkg (LPA)</label>
                <input
                  type="text"
                  value={highPkg}
                  onChange={(e) => setHighPkg(e.target.value)}
                  placeholder="48"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Placed %</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={placedPct}
                  onChange={(e) => setPlacedPct(e.target.value.replace(/\D/g, ''))}
                  placeholder="95"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Primary Cutoff Rank</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={primaryCutoffRank}
                  onChange={(e) => setPrimaryCutoffRank(e.target.value.replace(/\D/g, ''))}
                  placeholder="e.g. 3000"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Category</label>
                <select
                  value={primaryCategory}
                  onChange={(e) => setPrimaryCategory(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                >
                  {CUTOFF_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* In-Campus Hostel Toggle */}
            <div className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3">
              <span className="text-sm font-bold text-slate-800">In-Campus Hostel</span>
              <button
                type="button"
                onClick={() => setHasHostel(!hasHostel)}
                className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                  hasHostel ? 'bg-indigo-600' : 'bg-slate-300'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    hasHostel ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Rating (1-5)</label>
                <input
                  type="text"
                  value={rating}
                  onChange={(e) => setRating(e.target.value)}
                  placeholder="4.6"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Top Recruiters (comma-sep)</label>
                <input
                  type="text"
                  value={topRecruiters}
                  onChange={(e) => setTopRecruiters(e.target.value)}
                  placeholder="Google, Microsoft, Infosys"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Website URL</label>
              <input
                type="text"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://college.edu.in"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Google Maps Query / Address</label>
              <input
                type="text"
                value={mapQuery}
                onChange={(e) => setMapQuery(e.target.value)}
                placeholder="College Name, District"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
              />
            </div>

            {/* College Banner Image */}
            <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/50">
              <p className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-amber-600" />
                <span>College Banner Image</span>
              </p>
              <input
                type="text"
                value={imageResUrl}
                onChange={(e) => setImageResUrl(e.target.value)}
                placeholder="Image URL (Optional)"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
              />
              <input
                ref={bannerInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    const b64 = await compressImageToBase64(f, 1000, 0.8);
                    setImageResUrl(b64);
                    notifySuccess('Banner image compressed & attached.', 'Image Ready');
                  } catch (err: any) {
                    notifyError(err?.message || 'Failed to process image');
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => bannerInputRef.current?.click()}
                className="w-full py-2.5 px-4 rounded-xl border border-indigo-300 bg-white hover:bg-indigo-50 text-indigo-700 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Upload Banner from Gallery</span>
              </button>
            </div>

            <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={notifyOnSave}
                onChange={(e) => setNotifyOnSave(e.target.checked)}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              <span>Send push alert to students on save</span>
            </label>

            <button
              type="submit"
              disabled={isSavingCollege}
              className="w-full py-3 px-4 rounded-full bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-black text-sm shadow-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isSavingCollege ? 'Saving...' : editingId ? 'Update College' : 'Save College'}</span>
            </button>

            <button
              type="button"
              onClick={handleNotifyAllRecommendation}
              className="w-full py-2.5 px-4 rounded-full border border-indigo-300 bg-white hover:bg-indigo-50 text-indigo-700 font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              <span>Notify All Students (College Recommendation)</span>
            </button>
          </form>

          {/* Recommendation Database Colleges List */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="text-base font-extrabold text-slate-900">
                Recommendation Database Colleges ({filteredColleges.length})
              </h3>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search college, code, district..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                />
              </div>
            </div>

            {filteredColleges.map((col) => {
              const colCutoffs = cutoffs.filter((c) => c.collegeId === col.id);
              const gmRank = col.cutoffRank || colCutoffs[0]?.categoryCutoffs?.GM || 0;
              return (
                <div
                  key={col.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <h4 className="font-extrabold text-base text-slate-900 truncate">{col.name}</h4>
                      <p className="text-xs font-semibold text-slate-500">
                        Code: {col.code || 'N/A'} • {col.district || 'Karnataka'} • {col.collegeType || 'Private'}
                      </p>
                      <p className="text-xs font-extrabold text-teal-700">
                        Fee: ₹{col.tuitionFeePerYear || 0}/yr • NAAC {col.naacGrade || 'A'} • NIRF #{col.nirfRank || 0} • Cutoff #{gmRank}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await requestConfirm({
                          title: 'Delete Recommendation College?',
                          itemName: col.name,
                          message: `Delete ${col.name} and all its branch cutoffs from Firebase?`,
                          isDestructive: true,
                        });
                        if (ok) {
                          await deleteCollege(col.id);
                          notifySuccess(`Deleted "${col.name}".`, 'College Deleted');
                        }
                      }}
                      className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Delete College"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {colCutoffs.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {colCutoffs.map((c) => (
                        <span
                          key={c.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 text-[11px] font-bold"
                        >
                          {c.branchCode}: GM #{c.categoryCutoffs?.GM || '-'}
                          <button
                            type="button"
                            onClick={() => deleteCutoff(c.id, col.id, c.branchCode)}
                            className="text-rose-500 hover:text-rose-700 ml-1 cursor-pointer"
                            title="Delete branch cutoff"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => handleLoadCollegeForEdit(col)}
                      className="py-2 px-3 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-indigo-700 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Details</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openCutoffModal(col)}
                      className="py-2 px-3 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>Edit Cutoffs</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* SUB-TAB 2: BUTTONS & UI                                      */}
      {/* ============================================================ */}
      {subTab === 'buttons' && (
        <div className="space-y-5">
          {/* Feature Access & Header Controls */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-indigo-600" />
              <span>Feature Access &amp; Header Controls</span>
            </h3>

            <div className="flex items-center justify-between py-2 border-b border-slate-100">
              <div>
                <p className="text-sm font-extrabold text-slate-900">Feature Enabled for Students</p>
                <p className="text-xs font-semibold text-slate-500">Students can open College Recommendation</p>
              </div>
              <button
                type="button"
                onClick={() => handleToggleControlKey('isFeatureEnabled', !collegeRecControl.isFeatureEnabled)}
                className={`w-12 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                  collegeRecControl.isFeatureEnabled ? 'bg-indigo-600' : 'bg-slate-300'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    collegeRecControl.isFeatureEnabled ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-slate-100">
              <div>
                <p className="text-sm font-extrabold text-slate-900">Require Premium Pass</p>
                <p className="text-xs font-semibold text-slate-500">Shows Premium lock for free users</p>
              </div>
              <button
                type="button"
                onClick={() => handleToggleControlKey('requirePremium', !collegeRecControl.requirePremium)}
                className={`w-12 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                  collegeRecControl.requirePremium ? 'bg-indigo-600' : 'bg-slate-300'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    collegeRecControl.requirePremium ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Paused / Disabled Message</label>
              <input
                type="text"
                value={headerForm.disabledMessage}
                onChange={(e) => setHeaderForm({ ...headerForm, disabledMessage: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Student Screen Header Title</label>
              <input
                type="text"
                value={headerForm.headerTitle}
                onChange={(e) => setHeaderForm({ ...headerForm, headerTitle: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Header Subtitle</label>
                <input
                  type="text"
                  value={headerForm.headerSubtitle}
                  onChange={(e) => setHeaderForm({ ...headerForm, headerSubtitle: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Top Badge</label>
                <input
                  type="text"
                  value={headerForm.badgeText}
                  onChange={(e) => setHeaderForm({ ...headerForm, badgeText: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Student Top Notice Banner (Optional)</label>
              <input
                type="text"
                value={headerForm.adminBannerText}
                onChange={(e) => setHeaderForm({ ...headerForm, adminBannerText: e.target.value })}
                placeholder="Optional notice banner shown at top of Student Portal"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
              />
            </div>

            <button
              type="button"
              disabled={isSavingHeader}
              onClick={handleSaveHeaderSettings}
              className="w-full py-3 px-4 rounded-full bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-black text-sm shadow-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{isSavingHeader ? 'Saving...' : 'Save Header & Access Settings'}</span>
            </button>
          </div>

          {/* Student Portal Buttons & Filters (20 switches) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-base font-extrabold text-slate-900">
                Student Portal Buttons &amp; Filters
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSetAllSwitches(true)}
                  className="px-3.5 py-1.5 rounded-full border border-indigo-300 text-indigo-700 hover:bg-indigo-50 text-xs font-extrabold cursor-pointer"
                >
                  All ON
                </button>
                <button
                  type="button"
                  onClick={() => handleSetAllSwitches(false)}
                  className="px-3.5 py-1.5 rounded-full border border-slate-300 text-slate-600 hover:bg-slate-50 text-xs font-extrabold cursor-pointer"
                >
                  All OFF
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {PORTAL_TOGGLE_ITEMS.map((item) => {
                const enabled = Boolean(collegeRecControl[item.key]);
                return (
                  <div key={item.key} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-extrabold text-slate-900">{item.title}</p>
                      <p className="text-xs font-semibold text-slate-500">{item.desc}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleControlKey(item.key, !enabled)}
                      className={`w-12 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
                        enabled ? 'bg-indigo-600' : 'bg-slate-300'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                          enabled ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* SUB-TAB 3: OPTIONS & CUSTOM                                  */}
      {/* ============================================================ */}
      {subTab === 'options' && (
        <div className="space-y-5">
          {/* 1. Rank Range Options */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-indigo-600" />
              <span>Rank Range Options (Add / Delete)</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={newRankLabel}
                onChange={(e) => setNewRankLabel(e.target.value)}
                placeholder="Label (e.g. 1 - 1,000)"
                className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
              />
              <input
                type="text"
                inputMode="numeric"
                value={newRankNum}
                onChange={(e) => setNewRankNum(e.target.value.replace(/\D/g, ''))}
                placeholder="Rank #"
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
              />
            </div>
            <button
              type="button"
              onClick={async () => {
                const lbl = newRankLabel.trim();
                const rnk = parseInt(newRankNum || '0', 10);
                if (!lbl || !rnk) {
                  notifyError('Enter both Label and numeric Rank #.');
                  return;
                }
                const next = [
                  ...collegeRecControl.rankRanges,
                  { id: crypto.randomUUID(), label: lbl, representativeRank: rnk },
                ];
                await saveCollegeRecControl({ ...collegeRecControl, rankRanges: next });
                setNewRankLabel('');
                setNewRankNum('');
              }}
              className="w-full py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer"
            >
              + Add Rank Range
            </button>
            {collegeRecControl.rankRanges.length === 0 ? (
              <p className="text-xs font-semibold text-slate-400">No rank ranges configured yet.</p>
            ) : (
              <div className="flex flex-wrap gap-2 pt-1">
                {collegeRecControl.rankRanges.map((r) => (
                  <span
                    key={r.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-bold"
                  >
                    {r.label} (#{r.representativeRank})
                    <button
                      type="button"
                      onClick={() =>
                        saveCollegeRecControl({
                          ...collegeRecControl,
                          rankRanges: collegeRecControl.rankRanges.filter((x) => x.id !== r.id),
                        })
                      }
                      className="text-rose-600 hover:text-rose-800 cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* 2-5. Categories, Preferred Branches, Districts, College Types */}
          {(
            [
              {
                title: 'Categories (Add / Delete)',
                placeholder: 'Category Code (e.g. GM, 2A, SC)',
                key: 'categories' as const,
                val: newCategory,
                setVal: setNewCategory,
                uppercase: true,
              },
              {
                title: 'Preferred Branches (Add / Delete)',
                placeholder: 'Branch Name or Code (e.g. CSE)',
                key: 'branches' as const,
                val: newBranch,
                setVal: setNewBranch,
                uppercase: false,
              },
              {
                title: 'Districts (Add / Delete)',
                placeholder: 'District Name (e.g. Bengaluru Urban)',
                key: 'districts' as const,
                val: newDistrict,
                setVal: setNewDistrict,
                uppercase: false,
              },
              {
                title: 'College Types (Add / Delete)',
                placeholder: 'Type (e.g. Autonomous, Government, Private)',
                key: 'collegeTypes' as const,
                val: newCollegeType,
                setVal: setNewCollegeType,
                uppercase: false,
              },
            ] as const
          ).map((sec) => {
            const items = collegeRecControl[sec.key];
            return (
              <div key={sec.key} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
                <h3 className="text-base font-extrabold text-slate-900">{sec.title}</h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={sec.val}
                    onChange={(e) => sec.setVal(e.target.value)}
                    placeholder={sec.placeholder}
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      let clean = sec.val.trim();
                      if (!clean) return;
                      if (sec.uppercase) clean = clean.toUpperCase();
                      if (items.some((x) => x.toLowerCase() === clean.toLowerCase())) return;
                      await saveCollegeRecControl({ ...collegeRecControl, [sec.key]: [...items, clean] });
                      sec.setVal('');
                    }}
                    className="px-5 py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                {items.length === 0 ? (
                  <p className="text-xs font-semibold text-slate-400">No options added yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {items.map((item) => (
                      <span
                        key={item}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-800 border border-slate-200 text-xs font-bold"
                      >
                        {item}
                        <button
                          type="button"
                          onClick={() =>
                            saveCollegeRecControl({
                              ...collegeRecControl,
                              [sec.key]: items.filter((x) => x !== item),
                            })
                          }
                          className="text-rose-600 hover:text-rose-800 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {/* 6. Custom Student Portal Buttons */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3.5">
            <h3 className="text-base font-extrabold text-slate-900">
              ⚡ Custom Student Portal Buttons (Add / Delete)
            </h3>

            <div className="grid grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Icon</label>
                <input
                  type="text"
                  value={customEmoji}
                  onChange={(e) => setCustomEmoji(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-center text-sm font-bold"
                />
              </div>
              <div className="col-span-3">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Button Label *</label>
                <input
                  type="text"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder="Button Label *"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { label: 'Open URL', type: 'OPEN_URL' },
                { label: 'Show Notice', type: 'SHOW_NOTICE' },
                { label: '1-on-1 Chat', type: 'NAV_SENIOR_CHAT' },
                { label: 'Student Connect', type: 'NAV_STUDENT_CONNECT' },
              ].map((a) => (
                <button
                  key={a.type}
                  type="button"
                  onClick={() => setCustomActionType(a.type)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                    customActionType === a.type
                      ? 'bg-indigo-100 text-indigo-800 border-indigo-400'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {a.label}
                </button>
              ))}
            </div>

            {(customActionType === 'OPEN_URL' || customActionType === 'SHOW_NOTICE') && (
              <div className="relative">
                <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={customTarget}
                  onChange={(e) => setCustomTarget(e.target.value)}
                  placeholder={
                    customActionType === 'OPEN_URL'
                      ? 'Target Website / Link URL'
                      : 'Notice message to display in popup'
                  }
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
            )}

            <button
              type="button"
              onClick={async () => {
                if (!customLabel.trim()) {
                  notifyError('Button Label is required.');
                  return;
                }
                const newBtn: AdminCustomControlButton = {
                  id: crypto.randomUUID(),
                  label: customLabel.trim(),
                  emoji: customEmoji.trim() || '🔗',
                  actionType: customActionType,
                  actionTarget: customTarget.trim(),
                  colorHex: '#0D9488',
                  isEnabled: true,
                };
                await saveCollegeRecControl({
                  ...collegeRecControl,
                  customButtons: [...collegeRecControl.customButtons, newBtn],
                });
                setCustomLabel('');
                setCustomTarget('');
              }}
              className="w-full py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer"
            >
              + Add Custom Button
            </button>

            {collegeRecControl.customButtons.length > 0 && (
              <div className="space-y-2 pt-2">
                {collegeRecControl.customButtons.map((btn) => (
                  <div
                    key={btn.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 truncate">
                        {btn.emoji} {btn.label} ({btn.actionType})
                      </p>
                      {btn.actionTarget && (
                        <p className="text-[11px] font-semibold text-slate-500 truncate">{btn.actionTarget}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        saveCollegeRecControl({
                          ...collegeRecControl,
                          customButtons: collegeRecControl.customButtons.filter((b) => b.id !== btn.id),
                        })
                      }
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: Edit Branch & Category Cutoffs                        */}
      {/* ============================================================ */}
      {cutoffModalCollege && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setCutoffModalCollege(null)}
        >
          <form
            onSubmit={handleSaveBranchCutoff}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg p-5 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Edit Branch Cutoffs</h3>
                <p className="text-xs font-semibold text-slate-500">{cutoffModalCollege.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setCutoffModalCollege(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Branch Code</label>
                <input
                  type="text"
                  value={modalBranchCode}
                  onChange={(e) => handleBranchCodeChange(e.target.value)}
                  placeholder="CSE / ISE / ECE / ALL"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold uppercase"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Branch Name</label>
                <input
                  type="text"
                  value={modalBranchName}
                  onChange={(e) => setModalBranchName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {CUTOFF_CATEGORIES.map((cat) => (
                <div key={cat}>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">{cat}</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={modalCategoryRanks[cat] || ''}
                    onChange={(e) =>
                      setModalCategoryRanks((prev) => ({
                        ...prev,
                        [cat]: e.target.value.replace(/\D/g, ''),
                      }))
                    }
                    placeholder="Rank"
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCutoffModalCollege(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-extrabold text-slate-700 cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Save Branch Cutoff</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
