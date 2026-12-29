import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Plus,
  Edit3,
  Trash2,
  Upload,
  Bell,
  Save,
  Sliders,
  Link2,
  Image as ImageIcon,
} from 'lucide-react';
import { useAdminData } from '../../context/AdminDataContext';
import {
  EngineeringBranch,
  BranchCategory,
  BranchExplorerCollegeEntry,
  BranchExplorerControlConfig,
  AdminCustomControlButton,
  CUTOFF_CATEGORIES,
  KARNATAKA_DISTRICTS,
} from '../../types';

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

const BRANCH_TOGGLE_ITEMS: {
  key: keyof BranchExplorerControlConfig;
  title: string;
  desc: string;
}[] = [
  { key: 'showSyncButton', title: 'Firebase Sync Button', desc: 'Top bar sync button' },
  { key: 'showBranchDropdown', title: 'Branch Selector Dropdown', desc: 'Select branch dropdown' },
  { key: 'showBranchOverviewCard', title: 'Branch Overview Card', desc: 'Overview, roles & skills card' },
  { key: 'showRankInput', title: 'KCET Rank Input', desc: 'Rank input for allotment indicator' },
  { key: 'showCategoryFilter', title: 'Category Filter Chips', desc: 'Category selector chips' },
  { key: 'showDistrictFilter', title: 'District Filter Bar & Modal', desc: 'District filter picker' },
  { key: 'showCollegeTypeFilter', title: 'College Type Filter Chips', desc: 'College type selector chips' },
  { key: 'showSearchButton', title: 'Search Cutoffs Button', desc: 'Primary search button' },
  { key: 'showViewAllToggleButton', title: 'View All Colleges Toggle', desc: 'Expand beyond top 5 button' },
  { key: 'showResetFiltersButton', title: 'Reset Filters Button', desc: 'Reset filters action button' },
  { key: 'showExpandDetailsToggle', title: 'Expand Card Details', desc: 'Allow expanding cards for cutoffs/links' },
  { key: 'showCategoryCutoffsGrid', title: 'Category Cutoffs Grid', desc: 'All-category rank pills in expanded card' },
  { key: 'showFeesAndPlacements', title: 'Fees & Placements Metrics', desc: 'Fee & LPA metrics row' },
  { key: 'showWebsiteButton', title: 'Website Button', desc: 'College website action button' },
  { key: 'showMapButton', title: 'Google Maps Button', desc: 'College map action button' },
  { key: 'showBrochureButton', title: 'Brochure Button', desc: 'College brochure link button' },
];

export const BranchExplorerTab: React.FC = () => {
  const {
    branches,
    saveBranch,
    deleteBranch,
    branchExplorerEntries,
    branchExplorerControl,
    saveBranchExplorerEntry,
    deleteBranchExplorerEntry,
    saveBranchExplorerControl,
    sendBroadcast,
    notifySuccess,
    notifyError,
    requestConfirm,
  } = useAdminData();

  const [subTab, setSubTab] = useState<'branches' | 'colleges' | 'controls'>('branches');

  // ============================================================
  // SUB-TAB 1: Branches Form
  // ============================================================
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [branchIcon, setBranchIcon] = useState('💻');
  const [branchCode, setBranchCode] = useState('');
  const [branchName, setBranchName] = useState('');
  const [streamCategory, setStreamCategory] = useState('');
  const [demandLabel, setDemandLabel] = useState('');
  const [branchAvgLpa, setBranchAvgLpa] = useState('');
  const [branchOverview, setBranchOverview] = useState('');
  const [futureScope, setFutureScope] = useState('');
  const [careerRoles, setCareerRoles] = useState('');
  const [requiredSkills, setRequiredSkills] = useState('');
  const [higherStudies, setHigherStudies] = useState('');
  const [isSavingBranch, setIsSavingBranch] = useState(false);

  const resetBranchForm = () => {
    setEditingBranchId(null);
    setBranchIcon('💻');
    setBranchCode('');
    setBranchName('');
    setStreamCategory('');
    setDemandLabel('');
    setBranchAvgLpa('');
    setBranchOverview('');
    setFutureScope('');
    setCareerRoles('');
    setRequiredSkills('');
    setHigherStudies('');
  };

  const handleEditBranch = (b: EngineeringBranch) => {
    setEditingBranchId(b.id);
    setBranchIcon(b.iconEmoji || '💻');
    setBranchCode(b.branchCode || '');
    setBranchName(b.branchName || '');
    setStreamCategory(b.category || '');
    setDemandLabel(b.futureDemandLevel || '');
    setBranchAvgLpa(b.avgStartingSalaryLpa ? String(b.avgStartingSalaryLpa) : '');
    setBranchOverview(b.overview || '');
    setFutureScope(b.futureScope || '');
    setCareerRoles((b.careerOpportunities || []).join(', '));
    setRequiredSkills((b.requiredSkills || []).join(', '));
    setHigherStudies((b.higherStudiesOptions || []).join(', '));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = branchCode.trim().toUpperCase();
    const cleanName = branchName.trim();
    if (!cleanCode || !cleanName) {
      notifyError('Branch Code and Branch Full Name are required.');
      return;
    }
    setIsSavingBranch(true);
    const id = editingBranchId || `br_${cleanCode.toLowerCase()}_${Date.now()}`;
    const splitList = (s: string) =>
      s
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);

    await saveBranch({
      id,
      branchCode: cleanCode,
      branchName: cleanName,
      iconEmoji: branchIcon.trim() || '💻',
      category: (streamCategory.trim() || 'Tech & AI') as BranchCategory,
      overview: branchOverview.trim(),
      futureDemandLevel: demandLabel.trim(),
      futureScope: futureScope.trim(),
      careerOpportunities: splitList(careerRoles),
      requiredSkills: splitList(requiredSkills),
      higherStudiesOptions: splitList(higherStudies),
      avgStartingSalaryLpa: parseFloat(branchAvgLpa || '0') || 0,
      topOfferingCollegesCount: 0,
      districtOrPlace: '',
    });

    setIsSavingBranch(false);
    notifySuccess(
      editingBranchId ? `Updated branch "${cleanCode}".` : `Saved branch stream "${cleanCode}".`,
      editingBranchId ? 'Branch Updated' : 'Branch Saved'
    );
    resetBranchForm();
  };

  // ============================================================
  // SUB-TAB 2: Branch Explorer Colleges & Cutoffs Form
  // ============================================================
  const activeCategories =
    branchExplorerControl.categories.length > 0
      ? branchExplorerControl.categories
      : [...CUTOFF_CATEGORIES];

  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [entryBranchCode, setEntryBranchCode] = useState('');
  const [entryBranchName, setEntryBranchName] = useState('');
  const [entryCollegeName, setEntryCollegeName] = useState('');
  const [entryCollegeCode, setEntryCollegeCode] = useState('');
  const [entryDistrict, setEntryDistrict] = useState('');
  const [entryCollegeType, setEntryCollegeType] = useState('');

  const districtOptions = useMemo(() => {
    const configured = (branchExplorerControl.districts || [])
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
  }, [branchExplorerControl.districts]);

  const isCustomConfiguredDistricts = (branchExplorerControl.districts || []).some((d) => d.trim().length > 0);
  const districtSelectValue = useMemo(() => {
    const trimmed = entryDistrict.trim();
    if (!trimmed) return '';
    const match = districtOptions.find((d) => d.toLowerCase() === trimmed.toLowerCase());
    return match ?? trimmed;
  }, [entryDistrict, districtOptions]);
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
    const configured = (branchExplorerControl.collegeTypes || [])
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
  }, [branchExplorerControl.collegeTypes]);

  const isCustomConfiguredCollegeTypes = (branchExplorerControl.collegeTypes || []).some((t) => t.trim().length > 0);
  const collegeTypeSelectValue = useMemo(() => {
    const trimmed = entryCollegeType.trim();
    if (!trimmed) return '';
    const match = collegeTypeOptions.find((t) => t.toLowerCase() === trimmed.toLowerCase());
    return match ?? trimmed;
  }, [entryCollegeType, collegeTypeOptions]);
  const hasCurrentCollegeTypeInOptions =
    collegeTypeSelectValue !== '' &&
    collegeTypeOptions.some((t) => t.toLowerCase() === collegeTypeSelectValue.toLowerCase());
  const [entryNaac, setEntryNaac] = useState('');
  const [entryNirf, setEntryNirf] = useState('');
  const [entryTuition, setEntryTuition] = useState('');
  const [entryHostel, setEntryHostel] = useState('');
  const [entryAvgLpa, setEntryAvgLpa] = useState('');
  const [entryHighLpa, setEntryHighLpa] = useState('');
  const [entryPlacedPct, setEntryPlacedPct] = useState('');
  const [entryCategoryCutoffs, setEntryCategoryCutoffs] = useState<Record<string, string>>({});
  const [entryWebsite, setEntryWebsite] = useState('');
  const [entryMapQuery, setEntryMapQuery] = useState('');
  const [entryBrochure, setEntryBrochure] = useState('');
  const [entryAdmissionNote, setEntryAdmissionNote] = useState('');
  const [entryOverview, setEntryOverview] = useState('');
  const [entryBannerUrl, setEntryBannerUrl] = useState('');
  const [notifyOnEntrySave, setNotifyOnEntrySave] = useState(true);
  const [isSavingEntry, setIsSavingEntry] = useState(false);

  const entryBannerInputRef = useRef<HTMLInputElement | null>(null);

  const resetEntryForm = () => {
    setEditingEntryId(null);
    setEntryBranchCode('');
    setEntryBranchName('');
    setEntryCollegeName('');
    setEntryCollegeCode('');
    setEntryDistrict('');
    setEntryCollegeType('');
    setEntryNaac('');
    setEntryNirf('');
    setEntryTuition('');
    setEntryHostel('');
    setEntryAvgLpa('');
    setEntryHighLpa('');
    setEntryPlacedPct('');
    setEntryCategoryCutoffs({});
    setEntryWebsite('');
    setEntryMapQuery('');
    setEntryBrochure('');
    setEntryAdmissionNote('');
    setEntryOverview('');
    setEntryBannerUrl('');
  };

  const handleEditEntry = (entry: BranchExplorerCollegeEntry) => {
    setEditingEntryId(entry.id);
    setEntryBranchCode(entry.branchCode || '');
    setEntryBranchName(entry.branchName || '');
    setEntryCollegeName(entry.collegeName || '');
    setEntryCollegeCode(entry.collegeCode || '');
    setEntryDistrict(entry.district || '');
    setEntryCollegeType(entry.collegeType || '');
    setEntryNaac(entry.naacGrade || '');
    setEntryNirf(entry.nirfRank ? String(entry.nirfRank) : '');
    setEntryTuition(entry.tuitionFeePerYear ? String(entry.tuitionFeePerYear) : '');
    setEntryHostel(entry.hostelFeePerYear ? String(entry.hostelFeePerYear) : '');
    setEntryAvgLpa(entry.avgPackageLpa ? String(entry.avgPackageLpa) : '');
    setEntryHighLpa(entry.highestPackageLpa ? String(entry.highestPackageLpa) : '');
    setEntryPlacedPct(entry.placementPercentage ? String(entry.placementPercentage) : '');
    const cutStrs: Record<string, string> = {};
    Object.entries(entry.categoryCutoffs || {}).forEach(([k, v]) => {
      if (v > 0) cutStrs[k] = String(v);
    });
    setEntryCategoryCutoffs(cutStrs);
    setEntryWebsite(entry.websiteUrl || '');
    setEntryMapQuery(entry.mapLocationQuery || '');
    setEntryBrochure(entry.brochureUrl || '');
    setEntryAdmissionNote(entry.admissionNote || '');
    setEntryOverview(entry.overview || '');
    setEntryBannerUrl(entry.imageResUrl || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = entryBranchCode.trim().toUpperCase();
    const cleanCol = entryCollegeName.trim();
    if (!cleanCode || !cleanCol) {
      notifyError('Branch Code and College Name are required.');
      return;
    }
    setIsSavingEntry(true);
    const id = editingEntryId || `bec_${cleanCode.toLowerCase()}_${Date.now()}`;
    const cutMap: Record<string, number> = {};
    Object.entries(entryCategoryCutoffs).forEach(([k, v]) => {
      const n = parseInt(v || '0', 10);
      if (n > 0) cutMap[k.toUpperCase().trim()] = n;
    });

    const ok = await saveBranchExplorerEntry({
      id,
      branchCode: cleanCode,
      branchName: entryBranchName.trim() || cleanCode,
      collegeName: cleanCol,
      collegeCode: entryCollegeCode.trim(),
      district: entryDistrict.trim(),
      collegeType: entryCollegeType.trim(),
      naacGrade: entryNaac.trim(),
      nirfRank: parseInt(entryNirf || '0', 10) || 0,
      tuitionFeePerYear: parseInt(entryTuition || '0', 10) || 0,
      hostelFeePerYear: parseInt(entryHostel || '0', 10) || 0,
      avgPackageLpa: parseFloat(entryAvgLpa || '0') || 0,
      highestPackageLpa: parseFloat(entryHighLpa || '0') || 0,
      placementPercentage: parseInt(entryPlacedPct || '0', 10) || 0,
      imageResUrl: entryBannerUrl.trim(),
      logoResUrl: '',
      websiteUrl: entryWebsite.trim(),
      mapLocationQuery: entryMapQuery.trim(),
      brochureUrl: entryBrochure.trim(),
      overview: entryOverview.trim(),
      admissionNote: entryAdmissionNote.trim(),
      categoryCutoffs: cutMap,
      updatedAtMillis: Date.now(),
    });

    if (ok && notifyOnEntrySave) {
      await sendBroadcast({
        title: `🔬 Branch Explorer Updated: ${cleanCol} (${cleanCode})`,
        message: `Updated ${cleanCol} ${cleanCode} cutoffs & details in Engineering Branch Explorer.`,
        type: 'COUNSELLING',
        targetUserId: 'ALL',
        targetUserEmail: '',
        actionType: 'NAV_BRANCH_EXPLORER',
      });
    }

    setIsSavingEntry(false);
    if (ok) {
      notifySuccess(
        editingEntryId ? `Updated "${cleanCol}" (${cleanCode}).` : `Saved "${cleanCol}" (${cleanCode}).`,
        editingEntryId ? 'Entry Updated' : 'Entry Saved'
      );
      resetEntryForm();
    }
  };

  const handleNotifyAllBranchExplorer = async () => {
    await sendBroadcast({
      title: '🔬 Branch Explorer Cutoffs Updated',
      message: 'New engineering branch streams, college cutoffs & placements are live in Branch Explorer!',
      type: 'COUNSELLING',
      targetUserId: 'ALL',
      targetUserEmail: '',
      actionType: 'NAV_BRANCH_EXPLORER',
    });
    notifySuccess('Push alert sent to all students!', 'Notification Sent');
  };

  // ============================================================
  // SUB-TAB 3: Controls & UI State
  // ============================================================
  const [headerForm, setHeaderForm] = useState({
    disabledMessage: branchExplorerControl.disabledMessage,
    headerTitle: branchExplorerControl.headerTitle,
    headerSubtitle: branchExplorerControl.headerSubtitle,
    badgeText: branchExplorerControl.badgeText,
    adminBannerText: branchExplorerControl.adminBannerText,
  });
  const [isSavingHeader, setIsSavingHeader] = useState(false);

  const [newCategory, setNewCategory] = useState('');
  const [newDistrict, setNewDistrict] = useState('');
  const [newCollegeType, setNewCollegeType] = useState('');

  const [customEmoji, setCustomEmoji] = useState('🔗');
  const [customLabel, setCustomLabel] = useState('');
  const [customActionType, setCustomActionType] = useState('OPEN_URL');
  const [customTarget, setCustomTarget] = useState('');

  useEffect(() => {
    setHeaderForm({
      disabledMessage: branchExplorerControl.disabledMessage || '',
      headerTitle: branchExplorerControl.headerTitle || 'Engineering Branch Explorer',
      headerSubtitle: branchExplorerControl.headerSubtitle || 'Admin Managed Branches & Cutoffs',
      badgeText: branchExplorerControl.badgeText || 'LIVE',
      adminBannerText: branchExplorerControl.adminBannerText || '',
    });
  }, [branchExplorerControl]);

  const handleToggleControlKey = async (key: keyof BranchExplorerControlConfig, val: boolean) => {
    await saveBranchExplorerControl({ ...branchExplorerControl, [key]: val });
  };

  const handleSetAllSwitches = async (val: boolean) => {
    const next: BranchExplorerControlConfig = { ...branchExplorerControl };
    BRANCH_TOGGLE_ITEMS.forEach((item) => {
      (next as any)[item.key] = val;
    });
    await saveBranchExplorerControl(next);
    notifySuccess(val ? 'All Branch Explorer switches turned ON.' : 'All switches turned OFF.');
  };

  const handleSaveHeaderSettings = async () => {
    setIsSavingHeader(true);
    const ok = await saveBranchExplorerControl({
      ...branchExplorerControl,
      disabledMessage: headerForm.disabledMessage.trim() || 'Branch Explorer is currently paused by Admin.',
      headerTitle: headerForm.headerTitle.trim() || 'Engineering Branch Explorer',
      headerSubtitle: headerForm.headerSubtitle.trim() || 'Admin Managed Branches & Cutoffs',
      badgeText: headerForm.badgeText.trim() || 'LIVE',
      adminBannerText: headerForm.adminBannerText.trim(),
    });
    setIsSavingHeader(false);
    if (ok) notifySuccess('Header & Access settings saved to Firebase!', 'Settings Saved');
  };

  return (
    <div className="space-y-5 pb-10 max-w-5xl mx-auto">
      {/* Header Card */}
      <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-5 space-y-1">
        <h2 className="text-lg font-extrabold text-emerald-950 flex items-center gap-2">
          <Compass className="w-5 h-5 text-emerald-700" />
          <span>Branch Explorer Admin Center</span>
        </h2>
        <p className="text-xs font-semibold text-emerald-800/80">
          Completely separate from College Recommendation. Add or delete branch streams, branch-specific colleges &amp; cutoffs, filter options, and Student Portal buttons.
        </p>
      </div>

      {/* 3 Sub-Tabs */}
      <div className="grid grid-cols-3 bg-white rounded-2xl border border-slate-200 p-1 shadow-sm">
        <button
          type="button"
          onClick={() => setSubTab('branches')}
          className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
            subTab === 'branches'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-emerald-800 hover:bg-slate-50'
          }`}
        >
          Branches ({branches.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('colleges')}
          className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
            subTab === 'colleges'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-emerald-800 hover:bg-slate-50'
          }`}
        >
          Colleges ({branchExplorerEntries.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('controls')}
          className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
            subTab === 'controls'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-emerald-800 hover:bg-slate-50'
          }`}
        >
          Controls &amp; UI
        </button>
      </div>

      {/* ============================================================ */}
      {/* SUB-TAB 1: BRANCHES                                          */}
      {/* ============================================================ */}
      {subTab === 'branches' && (
        <div className="space-y-5">
          <form
            onSubmit={handleSaveBranch}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-600" />
                <span>{editingBranchId ? 'Edit Engineering Branch Stream' : 'Add Engineering Branch Stream'}</span>
              </h3>
              {editingBranchId && (
                <button
                  type="button"
                  onClick={resetBranchForm}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Icon</label>
                <input
                  type="text"
                  value={branchIcon}
                  onChange={(e) => setBranchIcon(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-center text-base font-bold"
                />
              </div>
              <div className="col-span-3">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Code * (e.g. CSE)</label>
                <input
                  type="text"
                  required
                  value={branchCode}
                  onChange={(e) => setBranchCode(e.target.value.toUpperCase())}
                  placeholder="Code * (e.g. CSE)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold uppercase"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Branch Full Name *</label>
              <input
                type="text"
                required
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder="Branch Full Name *"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Stream Category</label>
                <input
                  type="text"
                  value={streamCategory}
                  onChange={(e) => setStreamCategory(e.target.value)}
                  placeholder="Tech & AI"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Demand Label</label>
                <input
                  type="text"
                  value={demandLabel}
                  onChange={(e) => setDemandLabel(e.target.value)}
                  placeholder="Very High Demand"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Avg LPA</label>
                <input
                  type="text"
                  value={branchAvgLpa}
                  onChange={(e) => setBranchAvgLpa(e.target.value)}
                  placeholder="12.5"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Overview</label>
              <textarea
                rows={2}
                value={branchOverview}
                onChange={(e) => setBranchOverview(e.target.value)}
                placeholder="Overview"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Future Scope</label>
              <input
                type="text"
                value={futureScope}
                onChange={(e) => setFutureScope(e.target.value)}
                placeholder="Future Scope"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Career Roles (comma-separated)</label>
              <input
                type="text"
                value={careerRoles}
                onChange={(e) => setCareerRoles(e.target.value)}
                placeholder="Software Engineer, AI Engineer, Data Scientist"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Required Skills (comma-separated)</label>
              <input
                type="text"
                value={requiredSkills}
                onChange={(e) => setRequiredSkills(e.target.value)}
                placeholder="DSA, Python, System Design"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Higher Studies Options (comma-separated)</label>
              <input
                type="text"
                value={higherStudies}
                onChange={(e) => setHigherStudies(e.target.value)}
                placeholder="M.Tech, MS, MBA"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
              />
            </div>

            <button
              type="submit"
              disabled={isSavingBranch}
              className="w-full py-3 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-black text-sm shadow-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isSavingBranch ? 'Saving...' : editingBranchId ? 'Update Branch Stream' : 'Save Branch Stream'}</span>
            </button>
          </form>

          {/* Saved Branch Streams */}
          <div className="space-y-3">
            <h3 className="text-base font-extrabold text-slate-900">
              Saved Branch Streams ({branches.length})
            </h3>
            {branches.length === 0 ? (
              <p className="text-xs font-semibold text-slate-500">No branches added yet.</p>
            ) : (
              branches.map((b) => (
                <div
                  key={b.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-2xl shrink-0">{b.iconEmoji || '💻'}</span>
                    <div className="min-w-0">
                      <h4 className="font-extrabold text-sm text-slate-900 truncate">
                        {b.branchCode} — {b.branchName}
                      </h4>
                      <p className="text-xs font-semibold text-slate-500 truncate">
                        {[b.category, b.futureDemandLevel, b.avgStartingSalaryLpa ? `Avg ₹${b.avgStartingSalaryLpa} LPA` : '']
                          .filter(Boolean)
                          .join(' • ')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEditBranch(b)}
                      className="p-2 rounded-lg text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                      title="Edit Branch"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await requestConfirm({
                          title: 'Delete Branch Stream?',
                          itemName: `${b.branchCode} — ${b.branchName}`,
                          message: 'Delete this branch stream from Firebase?',
                          isDestructive: true,
                        });
                        if (ok) {
                          await deleteBranch(b.id);
                          notifySuccess(`Deleted "${b.branchCode}".`, 'Branch Deleted');
                        }
                      }}
                      className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Delete Branch"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* SUB-TAB 2: COLLEGES & CUTOFFS                                */}
      {/* ============================================================ */}
      {subTab === 'colleges' && (
        <div className="space-y-5">
          <form
            onSubmit={handleSaveEntry}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-600" />
                <span>
                  {editingEntryId ? 'Edit Branch Explorer College & Cutoffs' : 'Add Branch Explorer College & Cutoffs'}
                </span>
              </h3>
              {editingEntryId && (
                <button
                  type="button"
                  onClick={resetEntryForm}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Pick Saved Branch Stream</label>
              <select
                value={entryBranchCode}
                onChange={(e) => {
                  const code = e.target.value;
                  setEntryBranchCode(code);
                  const found = branches.find((b) => b.branchCode === code);
                  if (found) setEntryBranchName(found.branchName);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold bg-white"
              >
                <option value="">-- Pick Saved Branch Stream --</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.branchCode}>
                    {b.iconEmoji} {b.branchCode} — {b.branchName}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Branch Code *</label>
                <input
                  type="text"
                  required
                  value={entryBranchCode}
                  onChange={(e) => setEntryBranchCode(e.target.value.toUpperCase())}
                  placeholder="CSE"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold uppercase"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Branch Name</label>
                <input
                  type="text"
                  value={entryBranchName}
                  onChange={(e) => setEntryBranchName(e.target.value)}
                  placeholder="Computer Science & Engineering"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">College Name *</label>
              <input
                type="text"
                required
                value={entryCollegeName}
                onChange={(e) => setEntryCollegeName(e.target.value)}
                placeholder="College Name *"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">College Code</label>
                <input
                  type="text"
                  value={entryCollegeCode}
                  onChange={(e) => setEntryCollegeCode(e.target.value)}
                  placeholder="e.g. E001"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">District / Place</label>
                <select
                  value={districtSelectValue}
                  onChange={(e) => setEntryDistrict(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Select District / Place</option>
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
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">College Type</label>
                <select
                  value={collegeTypeSelectValue}
                  onChange={(e) => setEntryCollegeType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Select Type</option>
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
                    ? 'Synced with app College Type Filter.'
                    : 'Default types (customize in Options & Custom).'}
                </p>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">NAAC Grade</label>
                <input
                  type="text"
                  value={entryNaac}
                  onChange={(e) => setEntryNaac(e.target.value)}
                  placeholder="A++"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">NIRF #</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={entryNirf}
                  onChange={(e) => setEntryNirf(e.target.value.replace(/\D/g, ''))}
                  placeholder="45"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Tuition Fee (₹/yr)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={entryTuition}
                  onChange={(e) => setEntryTuition(e.target.value.replace(/\D/g, ''))}
                  placeholder="118000"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Hostel Fee (₹/yr)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={entryHostel}
                  onChange={(e) => setEntryHostel(e.target.value.replace(/\D/g, ''))}
                  placeholder="85000"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Avg LPA</label>
                <input
                  type="text"
                  value={entryAvgLpa}
                  onChange={(e) => setEntryAvgLpa(e.target.value)}
                  placeholder="14.5"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">High LPA</label>
                <input
                  type="text"
                  value={entryHighLpa}
                  onChange={(e) => setEntryHighLpa(e.target.value)}
                  placeholder="58"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Placed %</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={entryPlacedPct}
                  onChange={(e) => setEntryPlacedPct(e.target.value.replace(/\D/g, ''))}
                  placeholder="96"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>
            </div>

            {/* Category Cutoff Ranks */}
            <div className="rounded-xl border border-slate-200 p-4 space-y-2.5 bg-slate-50/60">
              <p className="text-xs font-extrabold text-slate-800">🎯 Category Cutoff Ranks</p>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                {activeCategories.map((cat) => (
                  <div key={cat}>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">{cat}</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={entryCategoryCutoffs[cat] || ''}
                      onChange={(e) =>
                        setEntryCategoryCutoffs((prev) => ({
                          ...prev,
                          [cat]: e.target.value.replace(/\D/g, ''),
                        }))
                      }
                      placeholder={cat}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <input
                type="text"
                value={entryWebsite}
                onChange={(e) => setEntryWebsite(e.target.value)}
                placeholder="Official Website URL"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
              />
              <input
                type="text"
                value={entryMapQuery}
                onChange={(e) => setEntryMapQuery(e.target.value)}
                placeholder="Google Maps Query / Address"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
              />
              <input
                type="text"
                value={entryBrochure}
                onChange={(e) => setEntryBrochure(e.target.value)}
                placeholder="Brochure PDF / Link URL (Optional)"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
              />
              <input
                type="text"
                value={entryAdmissionNote}
                onChange={(e) => setEntryAdmissionNote(e.target.value)}
                placeholder="Admission / Exam Note (Optional)"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
              />
              <input
                type="text"
                value={entryOverview}
                onChange={(e) => setEntryOverview(e.target.value)}
                placeholder="Branch-College Highlights (Optional)"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
              />
            </div>

            {/* Campus Banner / Photo */}
            <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/50">
              <p className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-amber-600" />
                <span>Campus Banner / Photo</span>
              </p>
              <input
                type="text"
                value={entryBannerUrl}
                onChange={(e) => setEntryBannerUrl(e.target.value)}
                placeholder="Banner Image URL (Optional)"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
              />
              <input
                ref={entryBannerInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    const b64 = await compressImageToBase64(f, 1000, 0.8);
                    setEntryBannerUrl(b64);
                    notifySuccess('Banner image compressed & attached.', 'Image Ready');
                  } catch (err: any) {
                    notifyError(err?.message || 'Failed to process image');
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => entryBannerInputRef.current?.click()}
                className="w-full py-2.5 px-4 rounded-xl border border-indigo-300 bg-white hover:bg-indigo-50 text-indigo-700 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Upload Banner from Gallery</span>
              </button>
            </div>

            <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={notifyOnEntrySave}
                onChange={(e) => setNotifyOnEntrySave(e.target.checked)}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              <span>Send push alert to students on save</span>
            </label>

            <button
              type="submit"
              disabled={isSavingEntry}
              className="w-full py-3 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-black text-sm shadow-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isSavingEntry ? 'Saving...' : editingEntryId ? 'Update Entry' : 'Save Entry'}</span>
            </button>

            <button
              type="button"
              onClick={handleNotifyAllBranchExplorer}
              className="w-full py-2.5 px-4 rounded-full border border-indigo-300 bg-white hover:bg-indigo-50 text-indigo-700 font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              <span>Notify All Students (Branch Explorer)</span>
            </button>
          </form>

          {/* Branch Explorer Colleges List */}
          <div className="space-y-3">
            <h3 className="text-base font-extrabold text-slate-900">
              Branch Explorer Colleges ({branchExplorerEntries.length})
            </h3>
            {branchExplorerEntries.length === 0 ? (
              <p className="text-xs font-semibold text-slate-500">No Branch Explorer college entries added yet.</p>
            ) : (
              branchExplorerEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <h4 className="font-extrabold text-sm text-slate-900 truncate">
                      {entry.collegeName} ({entry.branchCode})
                    </h4>
                    <p className="text-xs font-semibold text-slate-500">
                      {[entry.collegeCode, entry.district, entry.collegeType].filter(Boolean).join(' • ')}
                    </p>
                    <p className="text-xs font-extrabold text-emerald-700">
                      {Object.entries(entry.categoryCutoffs || {})
                        .map(([k, v]) => `${k} #${v}`)
                        .join(' | ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEditEntry(entry)}
                      className="p-2 rounded-lg text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await requestConfirm({
                          title: 'Delete Branch Explorer Entry?',
                          itemName: `${entry.collegeName} (${entry.branchCode})`,
                          message: 'Delete this entry from Firebase?',
                          isDestructive: true,
                        });
                        if (ok) {
                          await deleteBranchExplorerEntry(entry.id);
                          notifySuccess(`Deleted "${entry.collegeName}".`, 'Entry Deleted');
                        }
                      }}
                      className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* SUB-TAB 3: CONTROLS & UI                                     */}
      {/* ============================================================ */}
      {subTab === 'controls' && (
        <div className="space-y-5">
          {/* Feature Access & Header Controls */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-emerald-600" />
              <span>Feature Access &amp; Header Controls</span>
            </h3>

            <div className="flex items-center justify-between py-2 border-b border-slate-100">
              <div>
                <p className="text-sm font-extrabold text-slate-900">Feature Enabled for Students</p>
                <p className="text-xs font-semibold text-slate-500">Students can open Branch Explorer</p>
              </div>
              <button
                type="button"
                onClick={() => handleToggleControlKey('isFeatureEnabled', !branchExplorerControl.isFeatureEnabled)}
                className={`w-12 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                  branchExplorerControl.isFeatureEnabled ? 'bg-indigo-600' : 'bg-slate-300'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    branchExplorerControl.isFeatureEnabled ? 'translate-x-6' : 'translate-x-0'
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
                onClick={() => handleToggleControlKey('requirePremium', !branchExplorerControl.requirePremium)}
                className={`w-12 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                  branchExplorerControl.requirePremium ? 'bg-indigo-600' : 'bg-slate-300'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    branchExplorerControl.requirePremium ? 'translate-x-6' : 'translate-x-0'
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
                placeholder="Optional notice banner shown at top of Branch Explorer"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
              />
            </div>

            <button
              type="button"
              disabled={isSavingHeader}
              onClick={handleSaveHeaderSettings}
              className="w-full py-3 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-black text-sm shadow-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{isSavingHeader ? 'Saving...' : 'Save Header & Access Settings'}</span>
            </button>
          </div>

          {/* 16 Student Portal Buttons & Filters */}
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
              {BRANCH_TOGGLE_ITEMS.map((item) => {
                const enabled = Boolean(branchExplorerControl[item.key]);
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

          {/* Categories, Districts, College Types */}
          {(
            [
              {
                title: '🏷️ Branch Explorer Categories (Add / Delete)',
                placeholder: 'Category Code (e.g. GM, 2A, SC)',
                key: 'categories' as const,
                val: newCategory,
                setVal: setNewCategory,
                uppercase: true,
              },
              {
                title: '📍 Districts (Add / Delete)',
                placeholder: 'District Name',
                key: 'districts' as const,
                val: newDistrict,
                setVal: setNewDistrict,
                uppercase: false,
              },
              {
                title: '🏫 College Types (Add / Delete)',
                placeholder: 'College Type (e.g. Autonomous, Government)',
                key: 'collegeTypes' as const,
                val: newCollegeType,
                setVal: setNewCollegeType,
                uppercase: false,
              },
            ] as const
          ).map((sec) => {
            const items = branchExplorerControl[sec.key];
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
                      await saveBranchExplorerControl({
                        ...branchExplorerControl,
                        [sec.key]: [...items, clean],
                      });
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
                            saveBranchExplorerControl({
                              ...branchExplorerControl,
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

          {/* Custom Student Portal Buttons */}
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
                await saveBranchExplorerControl({
                  ...branchExplorerControl,
                  customButtons: [...branchExplorerControl.customButtons, newBtn],
                });
                setCustomLabel('');
                setCustomTarget('');
              }}
              className="w-full py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer"
            >
              + Add Custom Button
            </button>

            {branchExplorerControl.customButtons.length > 0 && (
              <div className="space-y-2 pt-2">
                {branchExplorerControl.customButtons.map((btn) => (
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
                        saveBranchExplorerControl({
                          ...branchExplorerControl,
                          customButtons: branchExplorerControl.customButtons.filter((b) => b.id !== btn.id),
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
    </div>
  );
};
