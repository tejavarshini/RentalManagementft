const { useEffect, useRef, useState } = React;
const pages = ['Overview', 'Properties', 'Applications', 'References', 'Rent', 'Maintenance'];
const formatMoney = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format;
const moneyFields = { type: 'number', min: 1, max: 10000000 };
const feedbackField = ['feedback', 'Feedback', { rows: 4, maxLength: 600 }];
const noteField = ['note', 'Update note', { rows: 3, maxLength: 1000 }];

async function request(action, input) {
  const response = await fetch('/api/' + action, input === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input)
  });
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('The server returned an unexpected response.');
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'The request failed.');
  return result;
}

const balance = entry => entry.paid ? 0 : entry.amount - entry.payments.reduce((total, payment) => total + payment.amount, 0);

function Button({ children, secondary, onClick, disabled }) {
  return <button type="button" className={secondary ? 'secondary' : undefined} onClick={onClick} disabled={disabled}>{children}</button>;
}

function Card({ title, badge, children }) {
  return <article className="card">{badge && <span className="tag">{badge}</span>}<h3>{title}</h3>{children}</article>;
}

function Actions({ children }) {
  return <div className="actions">{children}</div>;
}

function Field({ field }) {
  const [name, label, options = {}, choices] = field;
  const { optional, ...props } = options;
  const defaults = { name, required: !optional, ...props };
  return <label>{label}{choices ? <select {...defaults}>{choices.map(choice => <option key={choice}>{choice}</option>)}</select>
    : props.rows ? <textarea {...defaults} /> : <input {...defaults} />}</label>;
}

function Editor({ config, close }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { ref.current.showModal(); }, []);
  async function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await config.submit(Object.fromEntries(data), data);
      close();
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  }
  return <dialog ref={ref} onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <form onSubmit={submit}><h2>{config.title}</h2>
      {config.fields.map(field => <Field key={field[0]} field={field} />)}
      {error && <p className="form-error" role="alert">{error}</p>}
      <Actions><button disabled={busy}>{config.label}</button><Button secondary onClick={close} disabled={busy}>Cancel</Button></Actions>
    </form>
  </dialog>;
}

function PropertyComparison({ homes }) {
  const fields = [
    ['Location', home => home.city], ['Monthly rent', home => formatMoney(home.rent)],
    ['Deposit', home => home.deposit == null ? 'Not specified' : formatMoney(home.deposit)],
    ['Amenities', home => home.amenities || 'Not specified']
  ];
  return <section className="card comparison"><h2>Compare properties</h2>
    <table><thead><tr><th scope="col">Property details</th>{homes.map(home => <th scope="col" key={home.id}>{home.title}</th>)}</tr></thead>
      <tbody>{fields.map(([label, read]) => <tr key={label}><th scope="row">{label}</th>{homes.map(home => <td key={home.id}>{read(home)}</td>)}</tr>)}</tbody>
    </table>
  </section>;
}

const listingFields = (home = {}) => [
  ['deposit', 'Deposit in rupees (optional)', { ...moneyFields, min: 0, optional: true, defaultValue: home.deposit ?? '' }],
  ['amenities', 'Amenities (optional)', { rows: 2, maxLength: 250, optional: true, defaultValue: home.amenities }]
];

function Properties({ data, owner, compare, setCompare, run, edit, showReferences }) {
  const [query,setQuery] = useState('');
  const [available,setAvailable] = useState(false);
  const visible = data.homes.filter(home =>
    (!available || !home.occupied) && (home.title + ' ' + home.city).toLowerCase().includes(query.trim().toLowerCase()));
  const selected = data.homes.filter(home => compare.includes(home.id));
  function toggle(home) {
    if (compare.includes(home.id)) setCompare(compare.filter(id => id !== home.id));
    else if (compare.length < 3) setCompare([...compare, home.id]);
  }
  return <>
    {owner && <div className="bar"><h2>Your listings</h2><Button onClick={() => edit('Add property', [
      ['title','Property name',{maxLength:80}], ['city','City and locality',{maxLength:80}],
      ['rent','Monthly rent in rupees',moneyFields], ...listingFields()
    ], 'Save property', values => run('list', values, 'Property added.'))}>Add property</Button></div>}
    {!owner && selected.length > 0 && <PropertyComparison homes={selected} />}
    {!owner && <div className="bar maintenance-bar">
      <label>Search properties <input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
      <label><input type="checkbox" checked={available} onChange={event => setAvailable(event.target.checked)} /> Available only</label>
    </div>}
    <div className="grid">{visible.map(home => {
      const pending = data.applications.some(a => a.home === home.id && a.state === 'Pending');
      return <Card key={home.id} title={home.title} badge={home.occupied ? 'Occupied' : 'Available'}>
        <p className="muted">{home.city}</p><p>{formatMoney(home.rent)} / month</p>
        {home.deposit != null && <p>Deposit: {formatMoney(home.deposit)}</p>}
        {home.amenities && <p className="feedback">{home.amenities}</p>}
        {owner ? <>
          <Actions><Button secondary onClick={() => edit('Edit property details', listingFields(home), 'Save details', values =>
            run('listing-details', { home: home.id, ...values }, 'Listing updated.'))}>Edit deposit and amenities</Button></Actions>
          {home.flags.filter(flag => !flag.reviewed).map(flag => <div key={flag.other}>
            <p className="tag">Possible duplicate: same name, locality and rent</p>
            <Actions><Button secondary onClick={() => run('review-flag', { home: home.id, other: flag.other }, 'Flag marked reviewed.')}>Mark flag reviewed</Button></Actions>
          </div>)}
        </> : <><Actions>
          {!home.occupied && !pending && <Button onClick={() => edit('Apply for ' + home.title, [
            ['move','Preferred move-in date',{type:'date'}], ['share','Share past owner feedback',{},['Keep private','Share references']]
          ], 'Submit application', values => run('apply', { home: home.id, move: values.move, share: values.share === 'Share references' },
            'Application submitted.', 'Applications'))}>Apply</Button>}
          <Button secondary disabled={!compare.includes(home.id) && compare.length === 3} onClick={() => toggle(home)}>
            {compare.includes(home.id) ? 'Remove from comparison' : 'Compare'}</Button>
          <Button secondary onClick={() => showReferences('owner-references', { home: home.id }, 'Owner reviews for ' + home.title)}>Read owner reviews</Button>
        </Actions>{pending && <p>Application pending</p>}</>}
      </Card>;
    })}</div>
    {!visible.length && <p>{data.homes.length ? 'No properties match your filters.' : 'No properties listed yet.'}</p>}
  </>;
}

function Applications({ data, owner, run, edit, showReferences }) {
  if (!data.applications.length) return <p>No applications yet.</p>;
  return <div className="grid">{data.applications.map(a => {
    const input = { application: a.id };
    const change = state => run('transition', { ...input, state }, 'Application updated.');
    const occupied = data.homes.some(home => home.id === a.home && home.occupied);
    return <Card key={a.id} title={a.title} badge={a.state}>
      {owner && <p>{a.name}</p>}<p>Requested move-in: {a.move}</p>
      {a.feedback && <p className="feedback">{a.feedback}</p>}
      <Actions>
        {a.state === 'Pending' && (owner ? <>
          {!occupied && <Button onClick={() => change('Active')}>Accept and start tenancy</Button>}
          <Button secondary onClick={() => change('Declined')}>Decline</Button>
          {Boolean(a.share) && <Button secondary onClick={() => showReferences('references', input, 'References shared by ' + a.name)}>View shared references</Button>}
        </> : <>
          <Button secondary onClick={() => run('share', { ...input, share: !a.share }, 'Reference sharing updated.')}>{a.share ? 'Revoke reference access' : 'Share references'}</Button>
          <Button secondary onClick={() => change('Withdrawn')}>Withdraw</Button>
        </>)}
        {owner && a.state === 'Active' && <>
          <Button onClick={() => edit('Add rent entry', [
            ['month','Rent month',{type:'month'}],
            ['amount','Amount due in rupees',{...moneyFields,defaultValue:a.rent}],
            ['due_on','Due date',{type:'date'}]
          ], 'Add entry', values => run('rent-add', { ...input, ...values }, 'Rent entry added.', 'Rent'))}>Add rent entry</Button>
          <Button secondary onClick={() => change('Completed')}>Complete tenancy</Button>
        </>}
        {owner && ['Active','Completed'].includes(a.state) && !a.feedback &&
          <Button secondary onClick={() => edit('Tenancy feedback', [feedbackField], 'Save feedback', values =>
            run('feedback', { ...input, ...values }, 'Feedback saved.', 'References'))}>Leave feedback</Button>}
        {!owner && a.state === 'Completed' && !a.owner_feedback &&
          <Button onClick={() => edit('Review owner', [['feedback','Share your experience with prospective renters',{rows:4,maxLength:600}]],
            'Publish review', values => run('owner-feedback', { ...input, ...values }, 'Owner review published.', 'References'))}>Review owner</Button>}
      </Actions>
    </Card>;
  })}</div>;
}

function Review({ title, badge, feedback, response, disputed, ownerReview, children }) {
  return <Card title={title} badge={badge}><p className="feedback">{feedback}</p>
    {response && <p>{ownerReview ? 'Owner response' : 'Renter response'}: {response}</p>}
    {Boolean(disputed) && <p className="tag">Disputed by renter</p>}{children}</Card>;
}

function References({ data, owner, selected, run, edit }) {
  const responseForm = (action, a, response) => edit('Respond to feedback', [
    ['response','Your response',{rows:3,maxLength:240,defaultValue:response}]
  ], 'Save response', values => run(action, { application: a.id, ...values }, 'Response saved.'));
  if (selected) return <><h2>{selected.title}</h2>{selected.references.length ?
    <div className="grid">{selected.references.map((review,index) =>
      <Review key={index} title="Completed tenancy" {...review} ownerReview={selected.ownerReview} />)}</div>
    : <p>No reviews to show.</p>}</>;
  const feedback = data.applications.filter(a => a.feedback || a.owner_feedback);
  if (!feedback.length) return <p>No feedback to show.</p>;
  return <div className="grid">{feedback.map(a => <React.Fragment key={a.id}>
    {a.feedback && <Review {...a} badge="Renter feedback">{!owner && <Actions>
      <Button secondary onClick={() => responseForm('respond',a,a.response)}>{a.response ? 'Edit response' : 'Respond'}</Button>
      {!a.disputed && <Button secondary onClick={() => run('dispute',{application:a.id},'Feedback disputed.')}>Dispute feedback</Button>}
    </Actions>}</Review>}
    {a.owner_feedback && <Review title={a.title} badge="Owner review" feedback={a.owner_feedback} response={a.owner_response} ownerReview>
      {owner && <Actions><Button secondary onClick={() => responseForm('owner-response',a,a.owner_response)}>Respond as owner</Button></Actions>}
    </Review>}
  </React.Fragment>)}</div>;
}

function Rent({ data, owner, run, edit }) {
  if (!data.records.length) return <p>No rent entries yet. {owner && 'Add a rent entry from an active tenancy in Applications.'}</p>;
  return <div className="grid">{data.records.map(entry => {
    const due = balance(entry);
    const input = { application: entry.application, record: entry.id };
    return <Card key={entry.id} title={entry.title} badge={!due ? 'Paid' : entry.payments.length ? 'Partially paid' : 'Unpaid'}>
      {owner && <p>{entry.name}</p>}<p>{entry.month}: {formatMoney(entry.amount)}</p>
      {entry.due_on && <p>Due {entry.due_on}</p>}<p>Outstanding: {formatMoney(due)}</p>
      {entry.payments.map((payment,index) => <p key={index}>{formatMoney(payment.amount)} paid {payment.paid_on}
        {payment.reference && ' / ' + payment.reference}</p>)}
      {Boolean(entry.paid) && !entry.payments.length && <p>Previously marked paid. No payment date recorded.</p>}
      {owner && due > 0 && <Actions><Button onClick={() => {
        const request_id = crypto.randomUUID();
        edit('Record rent payment', [
        ['amount','Amount received in rupees',{...moneyFields,max:due,defaultValue:due}],
        ['paid_on','Date received',{type:'date'}], ['reference','Payment reference (optional)',{maxLength:120,optional:true}]
        ], 'Record payment', values => run('rent-payment', { ...input, ...values, request_id }, 'Payment recorded.'));
      }}>Record payment</Button></Actions>}
      {owner && Boolean(entry.paid) && !entry.payments.length && <Actions><Button secondary onClick={() =>
        run('rent-update', { ...input, paid:false }, 'Rent status updated.')}>Mark unpaid</Button></Actions>}
    </Card>;
  })}</div>;
}

async function photosFrom(data) {
  const files = data.getAll('photos').filter(file => file.name);
  if (files.length > 3) throw new Error('Choose up to three photos.');
  for (const file of files) {
    if (file.size > 2 * 1024 * 1024) throw new Error('Each photo must be 2 MB or smaller.');
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error('Use JPEG, PNG or WebP photos.');
  }
  return Promise.all(files.map(file => new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read a photo.'));
    reader.readAsDataURL(file);
  })));
}

function Maintenance({ data, owner, run, edit }) {
  const [filter,setFilter] = useState('All');
  const active = data.applications.filter(a => a.state === 'Active');
  const tickets = data.tickets.filter(ticket => filter === 'All' || filter === ticket.status);
  const transitions = { Open:['In progress','Resolved'], 'In progress':['Resolved'], Resolved:['Open'] };
  return <>
    <div className="bar maintenance-bar"><label>Status <select value={filter} onChange={event => setFilter(event.target.value)}>
      {['All','Open','In progress','Resolved'].map(option => <option key={option}>{option}</option>)}
    </select></label>
    {!owner && active.map(a => <Button key={a.id} onClick={() => edit('Report an issue at ' + a.title, [
      ['subject','Subject',{maxLength:100}], ['description','Describe the issue',{rows:4,maxLength:1500}],
      ['photos','Photos (optional, up to 3 at 2 MB each)',{type:'file',accept:'image/jpeg,image/png,image/webp',multiple:true,optional:true}]
    ], 'Submit ticket', async (values, fields) => {
      const photos = await photosFrom(fields);
      await run('maintenance-create', { application:a.id,subject:values.subject,description:values.description,photos }, 'Ticket submitted.');
      setFilter('All');
    })}>{active.length === 1 ? 'Report an issue' : 'Report an issue at ' + a.title}</Button>)}</div>
    {!tickets.length && <p>No maintenance tickets match this view.</p>}
    <div className="grid">{tickets.map(ticket => <Card key={ticket.id} title={ticket.subject} badge={ticket.status}>
      <p className="muted">{ticket.title}{owner ? ' / ' + ticket.name : ''}</p><p className="feedback">{ticket.description}</p>
      <div className="ticket-photos">{ticket.photos.map((photo,index) => <a key={photo.id} href={'/api/maintenance-photo/' + photo.id} target="_blank" rel="noopener">
        <img src={'/api/maintenance-photo/' + photo.id} alt={'Issue photo ' + (index+1)} loading="lazy" /></a>)}</div>
      <details open><summary>Timeline</summary><ol className="ticket-timeline">{ticket.timeline.map((event,index) => <li key={index}>
        <strong>{event.label}</strong><div className="muted">{event.name} / {event.role}</div>
        <time dateTime={event.created}>{new Date(event.created).toLocaleString()}</time>
        {event.note && <p className="feedback">{event.note}</p>}</li>)}</ol></details>
      <Actions><Button secondary onClick={() => edit('Add comment',[noteField],'Post comment',values =>
        run('maintenance-comment',{ticket:ticket.id,...values},'Comment added.'))}>Add comment</Button>
        {owner && <Button onClick={() => edit('Update ticket status',[
          ['status','New status',{},transitions[ticket.status]],noteField
        ],'Save update',values => run('maintenance-status',{ticket:ticket.id,...values},'Ticket updated.'))}>Update status</Button>}</Actions>
    </Card>)}</div>
  </>;
}

function Overview({ data, owner, navigate }) {
  const counters = [
    [owner ? 'Your properties' : 'Available properties',data.homes.filter(home => owner || !home.occupied).length,'Properties'],
    ['Pending applications',data.applications.filter(a => a.state === 'Pending').length,'Applications'],
    ['Rent entries with a balance',data.records.filter(entry => balance(entry) > 0).length,'Rent'],
    ['Unresolved maintenance tickets',data.tickets.filter(ticket => ticket.status !== 'Resolved').length,'Maintenance']
  ];
  return <div className="grid">{counters.map(([label,count,page]) => <article className="card" key={page}>
    <div className="stat">{count}</div><Button secondary onClick={() => navigate(page)}>{label}</Button>
  </article>)}</div>;
}

function App() {
  const [data,setData] = useState(null);
  const [page,setPage] = useState('Overview');
  const [status,setStatus] = useState('');
  const [editor,setEditor] = useState(null);
  const editorOpen = useRef(false);
  const [selected,setSelected] = useState(null);
  const [compare,setCompare] = useState([]);
  useEffect(() => {
    request('workspace').then(setData).catch(error => setStatus(error.message));
    const token = new URLSearchParams(location.hash.slice(1)).get('reset');
    if (token) {
      history.replaceState(null, '', location.pathname + location.search);
      edit('Set a new password', [
        ['password','New password',{type:'password',minLength:8,maxLength:128,autoComplete:'new-password'}]
      ], 'Reset password', async values => {
        setData(await request('reset-password', { ...values, token }));
        setStatus('Password reset. Sign in with your new password.');
      });
    }
  }, []);
  const owner = data?.account?.role === 'Owner';
  function navigate(next) { setPage(next); setSelected(null); setStatus(''); }
  function edit(title,fields,label,submit) {
    editorOpen.current = true;
    setEditor({title,fields,label,submit});
  }
  function closeEditor() {
    editorOpen.current = false;
    setEditor(null);
  }
  async function refresh() {
    try { setData(await request('workspace')); navigate(page); }
    catch (error) { setStatus(error.message); }
  }
  async function run(action,input,message,destination = page) {
    try {
      setData(await request(action,input));
      navigate(destination);
      setStatus(message);
      if (action === 'logout') setCompare([]);
    } catch (error) {
      if (editorOpen.current) throw error;
      setStatus(error.message);
    }
  }
  async function showReferences(action,input,title) {
    try {
      const { references } = await request(action,input);
      navigate('References');
      setSelected({ title,references,ownerReview:action === 'owner-references' });
    } catch (error) { setStatus(error.message); }
  }
  function auth(register) {
    const fields = [
      ['email','Email',{type:'email',maxLength:254,autoComplete:'email'}],
      ['password','Password',{type:'password',minLength:8,maxLength:128,autoComplete:register?'new-password':'current-password'}]
    ];
    if (register) fields.unshift(['name','Name',{maxLength:80}],['role','Account role',{},['Owner','Renter']],
      ['invite','Beta invite code',{type:'password',optional:true,maxLength:256}]);
    const label = register ? 'Create account' : 'Sign in';
    edit(label,fields,label,values => run(register?'register':'login',values,'','Overview'));
  }
  function recover() {
    edit('Recover your account', [['email','Email',{type:'email',maxLength:254,autoComplete:'email'}]],
      'Request reset link', async values => setStatus((await request('recover',values)).message));
  }
  const shared = { data,owner,run,edit,showReferences };
  return <>
    <aside><div className="brand"><span aria-hidden="true">&#8962;</span> RentLedger</div>
      {data?.account && <nav aria-label="Workspace">{pages.map(name =>
        <button key={name} type="button" aria-current={name === page ? 'page' : undefined} onClick={() => navigate(name)}>{name}</button>)}</nav>}
    </aside>
    <main><header><span>Rental workspace</span>{data?.account && <div id="account" className="actions">
      <span>{data.account.name} / {data.account.role}</span><Button secondary onClick={refresh}>Refresh</Button>
      <Button secondary onClick={() => run('logout',{},'','Overview')}>Sign out</Button></div>}</header>
      <p id="status" role="status">{status}</p>
      <div id="content"><section className="hero"><h1>{data?.account && page !== 'Overview' ? page : 'Your rental workspace'}</h1>
        {!data && !status && <p role="status">Loading workspace...</p>}
        {!data && status && <Actions><Button secondary onClick={refresh}>Retry</Button></Actions>}
        {data && !data.account && <Actions><Button onClick={() => auth(false)}>Sign in</Button>
          <Button secondary onClick={() => auth(true)}>Create account</Button>
          <Button secondary onClick={recover}>Forgot password?</Button></Actions>}
      </section>
      {data?.account && <>
        {page === 'Overview' && <Overview {...shared} navigate={navigate} />}
        {page === 'Properties' && <Properties {...shared} compare={compare} setCompare={setCompare} />}
        {page === 'Applications' && <Applications {...shared} />}
        {page === 'References' && <References {...shared} selected={selected} />}
        {page === 'Rent' && <Rent {...shared} />}
        {page === 'Maintenance' && <Maintenance {...shared} />}
      </>}
      </div>
      <footer className="workspace-legal"><a href="/privacy.html">Privacy draft</a><a href="/terms.html">Terms draft</a></footer>
    </main>
    {editor && <Editor config={editor} close={closeEditor} />}
  </>;
}

ReactDOM.createRoot(document.querySelector('#root')).render(<App />);
