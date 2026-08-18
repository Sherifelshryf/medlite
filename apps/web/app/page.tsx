const modules = ['Dashboard', 'Reservations', 'Patients', 'Doctors', 'Packages', 'Reports', 'Inventory'];

export default function Home() {
  return <main className="shell"><section><p className="eyebrow">NABTA · PROVIDER WORKSPACE</p><h1>Foundation ready.</h1><p className="copy">The provider system now has its production application structure, isolated service boundaries, and local infrastructure ready for feature development.</p><div className="actions"><a href="#roadmap">View roadmap</a><button>Sign in — Phase 2</button></div></section><aside><p className="eyebrow">SOURCE-DEFINED MODULES</p>{modules.map((module, index) => <div className="module" key={module}><span>0{index + 1}</span>{module}<b>Planned</b></div>)}</aside><section id="roadmap" className="roadmap"><p className="eyebrow">NEXT IMPLEMENTATION</p><h2>Authentication, tenant context, and roles.</h2><p>Every future provider-owned query will receive tenant context only from the authenticated session.</p></section></main>;
}
