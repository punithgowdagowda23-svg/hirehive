import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Circle, Clock } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ROLE_FAMILIES, ROLE_PROFILES } from '../data/roleProfiles';
import { RoleSkill } from '../types/hirehive';

export const JobGapView: React.FC = () => {
  const {
    t,
    profile,
    updateProfile,
    lastRoastSummary,
    skillGapProgress,
    updateSkillGap,
    portfolio,
    navigate,
  } = useAppState();

  const [filterMode, setFilterMode] = useState<'all' | 'must-have' | 'preferred' | 'high-gap'>('all');

  const activeRole = ROLE_PROFILES.find((r) => r.id === profile.targetRoleId) || ROLE_PROFILES[0];
  const familyRoles = ROLE_PROFILES.filter((r) => r.familyId === profile.discipline);

  const portfolioTextCombined = [
    portfolio.skillsText,
    ...portfolio.projects.map((p) => `${p.title} ${p.tools} ${p.summary}`),
  ]
    .join(' ')
    .toLowerCase();

  const getEvidenceInfo = (skill: RoleSkill) => {
    const state = skillGapProgress[skill.id];
    const matchedInRoast =
      lastRoastSummary &&
      lastRoastSummary.roleId === activeRole.id &&
      lastRoastSummary.matchedSkills.includes(skill.id);
    const matchedInPortfolio = skill.synonyms.some((syn) => portfolioTextCombined.includes(syn.toLowerCase()));

    const sources: string[] = [];
    if (matchedInRoast) sources.push('Local Resume Roast');
    if (matchedInPortfolio) sources.push('Portfolio Draft');
    if (state?.selfAssessed) sources.push('Self-assessment');
    if (state?.status === 'completed' && state.proofNote.trim()) sources.push('Completed proof');

    const hasEvidence = sources.length > 0;
    const gapPriority: 'High' | 'Medium' | 'Low' =
      state?.status === 'completed'
        ? 'Low'
        : skill.importance === 'must-have' && !hasEvidence
          ? 'High'
          : skill.importance === 'must-have' || !hasEvidence
            ? 'Medium'
            : 'Low';

    return {
      sources: sources.length > 0 ? sources.join(' · ') : 'No evidence supplied yet',
      gapPriority,
      hasEvidence,
    };
  };

  const filteredSkills = activeRole.skills.filter((skill) => {
    const info = getEvidenceInfo(skill);
    if (filterMode === 'must-have') return skill.importance === 'must-have';
    if (filterMode === 'preferred') return skill.importance === 'preferred';
    if (filterMode === 'high-gap') return info.gapPriority === 'High';
    return true;
  });

  const handleActionClick = (skill: RoleSkill) => {
    if (skill.actionType === 'learn' && skill.linkedCourseId) {
      navigate('learn');
    } else if (skill.actionType === 'interview') {
      navigate('interview-studio');
    } else if (skill.actionType === 'evidence' || skill.actionType === 'project') {
      navigate('portfolio-builder');
    } else {
      navigate('learn');
    }
  };

  const actionLabel = (skill: RoleSkill) => {
    switch (skill.actionType) {
      case 'learn':
        return 'Learn a lesson';
      case 'task':
        return 'Complete a task';
      case 'project':
        return 'Build a project';
      case 'interview':
        return 'Practise interview';
      case 'evidence':
        return 'Add evidence';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Role Selector */}
      <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">{t.jobGap.title}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{t.jobGap.subtitle}</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 lg:w-[420px]">
            <div>
              <label htmlFor="gap-discipline" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Role Family
              </label>
              <select
                id="gap-discipline"
                value={profile.discipline}
                onChange={(e) => {
                  const fam = e.target.value as typeof profile.discipline;
                  const first = ROLE_PROFILES.find((r) => r.familyId === fam);
                  updateProfile({ discipline: fam, targetRoleId: first ? first.id : profile.targetRoleId });
                }}
                className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
              >
                {ROLE_FAMILIES.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="gap-role" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Role Profile
              </label>
              <select
                id="gap-role"
                value={activeRole.id}
                onChange={(e) => updateProfile({ targetRoleId: e.target.value })}
                className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
              >
                {(familyRoles.length > 0 ? familyRoles : ROLE_PROFILES).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400 bg-[#FAF8F5] dark:bg-[#0E1318] p-3 rounded-xl border border-[#EFEAE2] dark:border-slate-800">
          {t.jobGap.estimateDisclaimer}
        </p>

        {/* Segmented Filter Controls */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F3EFE8] dark:bg-slate-900 rounded-xl w-fit">
          {(
            [
              { id: 'all', label: `All (${activeRole.skills.length})` },
              { id: 'must-have', label: 'Must-have' },
              { id: 'preferred', label: 'Preferred' },
              { id: 'high-gap', label: 'High Priority Gaps' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                filterMode === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Skill Gap Matrix Cards */}
      {filteredSkills.length === 0 ? (
        <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-8 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            No skills match this filter for {activeRole.title}.
          </p>
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className="mt-3 px-4 py-2 rounded-lg bg-[#C2410C] text-white text-xs font-semibold"
          >
            Show all skills
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredSkills.map((skill) => {
            const state = skillGapProgress[skill.id] || {
              status: 'not-started' as const,
              selfAssessed: false,
              proofNote: '',
            };
            const info = getEvidenceInfo(skill);

            return (
              <article
                key={skill.id}
                className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      <span>{skill.importance === 'must-have' ? 'Must-have skill' : 'Preferred skill'}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>Target: {skill.targetProficiency}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span
                        className={`font-semibold ${
                          info.gapPriority === 'High'
                            ? 'text-red-700 dark:text-red-400'
                            : info.gapPriority === 'Medium'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        Gap priority: {info.gapPriority}
                      </span>
                    </div>
                    <h3 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white mt-1">
                      {skill.name}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{skill.observableBehavior}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleActionClick(skill)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold whitespace-nowrap self-start shrink-0 min-h-[40px]"
                  >
                    <span>{actionLabel(skill)}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-[#FAF8F5] dark:bg-[#0E1318] p-3.5 rounded-xl border border-[#EFEAE2] dark:border-slate-800">
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">Evidence source: </span>
                    <span className="text-slate-600 dark:text-slate-400">{info.sources}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">Recommended proof: </span>
                    <span className="text-slate-600 dark:text-slate-400">{skill.recommendedProject}</span>
                  </div>
                </div>

                {/* Progress & Proof Controls */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {(
                      [
                        { id: 'not-started', label: 'Not started', icon: Circle },
                        { id: 'started', label: 'Started', icon: Clock },
                        { id: 'completed', label: 'Completed', icon: CheckCircle2 },
                      ] as const
                    ).map((st) => {
                      const Icon = st.icon;
                      const active = state.status === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => updateSkillGap(skill.id, { status: st.id })}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors min-h-[36px] ${
                            active
                              ? 'border-[#C2410C] bg-[#C2410C]/10 text-[#C2410C] dark:text-orange-400'
                              : 'border-[#E5DFD5] dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-[#F3EFE8] dark:hover:bg-slate-800'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{st.label}</span>
                        </button>
                      );
                    })}

                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 ml-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={state.selfAssessed}
                        onChange={(e) => updateSkillGap(skill.id, { selfAssessed: e.target.checked })}
                        className="rounded border-slate-400 accent-[#C2410C]"
                      />
                      <span>I can demonstrate this</span>
                    </label>
                  </div>

                  <div className="lg:w-80">
                    <label htmlFor={`proof-${skill.id}`} className="sr-only">
                      Proof or notes for {skill.name}
                    </label>
                    <input
                      id={`proof-${skill.id}`}
                      type="text"
                      value={state.proofNote}
                      onChange={(e) => updateSkillGap(skill.id, { proofNote: e.target.value })}
                      placeholder="Attach note or link to project proof…"
                      className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
