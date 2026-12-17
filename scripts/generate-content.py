#!/usr/bin/env python3
"""Generate public/content.json from the MCA syllabus PDF + Sem-1 PYQ answer PDFs.
Usage: python3 scripts/generate-content.py <syllabus.pdf> [cn.pdf os.pdf dbms.pdf]
Content is parsed, not invented: subject names/codes/units/topics come from the
syllabus detailed sections; PYQ headings (+ bullet points) for CN/OS/DBMS come
from the supplied answer PDFs. DS/Java PYQs and MCQ pools are generated from
syllabus topics and labelled as such in the data (source field).
"""
import json, re, subprocess, sys, random, os
random.seed(42)

def pdf_text(path):
    return subprocess.check_output(['pdftotext','-layout',path,'-'], text=True, errors='ignore')

SEM = {}
for c in [101,103,105,107,109]: SEM[c]=1
for c in [102,104,106]+list(range(108,135,2)): SEM[c]=2
for c in list(range(201,256,2)): SEM[c]=3

FOOTER = re.compile(r'Syllabus of Master of Computer Applications.*|approved by BoS.*|held on 01/08/2025.*', re.I)
UNIT_RE = re.compile(r'UNIT\s*[–\-—]?\s*(IV|III|II|I)\b', re.I)
ROMAN = {'I':1,'II':2,'III':3,'IV':4}

def clean(s):
    s = re.sub(r'\s+',' ',s).strip(' .;:-–—\t')
    return s

def topics_from_unit(text):
    # drop book-reference / hours lines
    lines=[]
    for ln in text.split('\n'):
        l=ln.strip()
        if not l: continue
        if FOOTER.search(l): continue
        if re.match(r'^\d+$',l): continue
        if re.search(r'No\. of Hours|Chapter\s*/?\s*Book Reference|Chapter/Book|TB\d|RB\d',l): continue
        if re.match(r'^[\[\]0-9,\s\-–—]+$',l): continue
        lines.append(l)
    blob=' '.join(lines)
    blob=re.sub(r'\(.*?\)', lambda m: m.group(0) if len(m.group(0))<40 else '', blob)
    topics=[]; seen=set()
    # split into clauses by . and ;
    for clause in re.split(r'[.;]', blob):
        clause=clean(clause)
        if len(clause)<4: continue
        group=None
        if ':' in clause:
            group, rest = clause.split(':',1)
            group=clean(group); clause=clean(rest)
            if len(group)>60: group=None
        parts=[clean(p) for p in clause.split(',')]
        # join fragments that are clearly continuations (lowercase start, short)
        merged=[]
        for p in parts:
            if merged and (len(p)<4 or (p and p[0].islower() and len(p.split())<=2)):
                merged[-1]=merged[-1]+', '+p
            else:
                merged.append(p)
        for p in merged:
            p=re.sub(r'^(and|&)\s+','',p,flags=re.I)
            p=clean(p)
            if not (3<=len(p)<=110): continue
            if re.search(r'TEXT BOOK|REFERENCE|Hours|Chapter',p,re.I): continue
            if len(p.split())>16: continue
            key=p.lower()
            if key in seen: continue
            seen.add(key)
            topics.append({'t':p.title() if p.isupper() else p, **({'g':group} if group else {})})
    return topics

def parse_syllabus(text):
    # course sections
    marks=list(re.finditer(r'Course Code:\s*MCA-\s*(\d+)([^\n]*)\n\s*Course Name:\s*(.+)', text))
    subjects={}
    for i,m in enumerate(marks):
        code=int(m.group(1))
        if code not in SEM: continue
        if code in subjects: continue
        start=m.end(); end=marks[i+1].start() if i+1<len(marks) else len(text)
        section=text[start:end]
        name=clean(m.group(3))
        units=[]
        um=list(UNIT_RE.finditer(section))
        for j,u in enumerate(um):
            n=ROMAN[u.group(1).upper()]
            if any(x['n']==n for x in units): continue
            ustart=u.end(); uend=um[j+1].start() if j+1<len(um) else len(section)
            chunk=section[ustart:uend]
            chunk=re.split(r'TEXT BOOKS:|REFERENCE BOOKS:',chunk)[0]
            next_n=ROMAN[um[j+1].group(1).upper()] if j+1<len(um) else n+1
            parts=re.split(r'(?=\n\s*No\. of Hours:)',chunk)
            parts=[x for x in parts if x.strip()]
            if next_n==n+2 and len(parts)>=2:
                t1=topics_from_unit(parts[0]); t2=topics_from_unit(' '.join(parts[1:]))
                if t1: units.append({'n':n,'topics':t1})
                if t2: units.append({'n':n+1,'topics':t2})
            else:
                tops=topics_from_unit(chunk)
                if tops: units.append({'n':n,'topics':tops})
        units.sort(key=lambda x:x['n'])
        subjects[code]={'code':f'MCA-{code}','name':name,'sem':SEM[code],'units':units}
    return [subjects[c] for c in sorted(subjects, key=lambda c:(SEM[c],c))]

BULLET=''
def parse_pyq_numbered(text, source):
    lines=text.split('\n'); qs=[]; cur=None
    qre=re.compile(r'^\s*(\d{1,3})\.\s+(.*\S)\s*$')
    for ln in lines:
        s=ln.strip()
        m=qre.match(ln)
        # question start: numbered, not a bullet, reasonably long / contains verb or ?
        if m and BULLET not in ln and len(s)>25 and not re.match(r'^\d+\.\s+(TB|RB)',s):
            if cur: qs.append(cur)
            cur={'q':m.group(2).strip(),'points':[],'source':source,'_open':True}
            continue
        if cur is not None:
            if BULLET in ln:
                cur['_open']=False
                p=clean(ln.split(BULLET,1)[1])
                if p: cur['points'].append(p)
            elif cur['_open'] and s and not re.match(r'^\d+$',s):
                cur['q']+=' '+s
            elif cur['points'] and s and not re.match(r'^\d+$',s) and not qre.match(ln):
                # continuation of last bullet (skip code-ish lines)
                if not re.search(r'[{};]|while|System\.|class |void |int |return',s):
                    cur['points'][-1]+=' '+s
    if cur: qs.append(cur)
    out=[]; seen=set()
    for q in qs:
        qq=clean(q['q'])
        if len(qq)<20 or len(qq)>420: continue
        if not re.search(r'\?|explain|describe|discuss|differentiate|write|what|how|define|draw|design|compare|list|state|derive|short note',qq,re.I): continue
        key=re.sub(r'[^a-z0-9]','',qq.lower())[:120]
        if key in seen: continue
        seen.add(key)
        pts=[clean(p) for p in q['points'] if 15<len(clean(p))<400][:14]
        out.append({'q':qq,'points':pts,'source':source})
    return out

def parse_pyq_cn(text, source):
    lines=text.split('\n'); qs=[]; cur=None
    qre=re.compile(r'^\s*Q(\d+)\(([a-z])\)\s*(.*)$')
    for ln in lines:
        s=ln.strip(); m=qre.match(ln)
        if m:
            if cur: qs.append(cur)
            cur={'q':m.group(3).strip(),'points':[],'source':source,'_open':True,'label':f"Q{m.group(1)}({m.group(2)})"}
            continue
        if cur is not None:
            if BULLET in ln:
                cur['_open']=False
                p=clean(ln.split(BULLET,1)[1])
                if p: cur['points'].append(p)
            elif cur['_open'] and s and not re.match(r'^\d+$',s) and not re.match(r'^\d{4}-\d{2}$',s):
                cur['q']+=' '+s
            elif cur['points'] and s and not re.match(r'^\d+$',s):
                if not re.search(r'[{};]|Delay =',s): cur['points'][-1]+=' '+s
    if cur: qs.append(cur)
    out=[]; seen=set()
    for q in qs:
        qq=clean(q['q'])
        if len(qq)<20 or len(qq)>340: continue
        key=re.sub(r'[^a-z0-9]','',qq.lower())[:120]
        if key in seen: continue
        seen.add(key)
        pts=[clean(p) for p in q['points'] if 15<len(clean(p))<400][:14]
        out.append({'q':qq,'points':pts,'source':source,'label':q.get('label','')})
    return out

def generated_pyqs(subject, count=24):
    tops=[(u['n'],t['t']) for u in subject['units'] for t in u['topics']]
    random.shuffle(tops)
    templates=[
        "Explain {t} in detail with a suitable example. (10 marks)",
        "Discuss {t}. Write its key properties, advantages and limitations. (10 marks)",
        "What is {t}? Explain its working / structure point-wise with a diagram description. (10 marks)",
        "Write a detailed short note on {t} with example and exam-important points. (5 marks)",
    ]
    out=[]
    for i,(n,t) in enumerate(tops[:count]):
        out.append({'q':templates[i%len(templates)].format(t=t),'points':[],
                    'source':'PYQ-style question generated from syllabus topics','unit':n,'topic':t})
    return out

# Hand-written core MCQs: (question, [options], answerIndex, unit)
CORE = {
'MCA-101':[
 ("A set with n elements has how many subsets?",["n","2n","2^n","n^2"],2,1),
 ("Which relation is reflexive, symmetric and transitive?",["Partial order","Equivalence relation","Function","Inverse relation"],1,1),
 ("Pigeonhole principle: 13 students, 12 months — at least two share?",["Name","Birth month","Roll number","Class"],1,1),
 ("A tautology is a proposition that is:",["Always false","Always true","Sometimes true","Undecidable"],1,2),
 ("K-Map is used for:",["Graph colouring","Boolean function minimization","Sorting","Integration"],1,2),
 ("gcd(48, 36) is:",["6","12","18","24"],1,3),
 ("Euler phi function φ(p) for prime p equals:",["p","p-1","1","p^2"],1,3),
 ("In a tree with n vertices, number of edges is:",["n","n-1","n+1","2n"],1,4),
 ("A graph with an Euler circuit must have all vertices of:",["Odd degree","Even degree","Degree 1","Degree 0"],1,4),
 ("Chromatic number of a bipartite graph (with edges) is:",["1","2","3","4"],1,4),
],
'MCA-103':[
 ("OSI model has how many layers?",["4","5","7","9"],2,1),
 ("Which device works at the Network layer?",["Hub","Switch","Router","Repeater"],2,1),
 ("TCP is a ___ protocol.",["Connectionless","Connection-oriented","Broadcast","Physical"],1,4),
 ("IPv4 address size is:",["32 bits","64 bits","128 bits","16 bits"],0,3),
 ("IPv6 address size is:",["32 bits","64 bits","128 bits","256 bits"],2,3),
 ("CSMA/CD is used in:",["Ethernet","Bluetooth","Satellite","Fibre only"],0,2),
 ("DNS translates:",["IP to MAC","Domain name to IP","MAC to IP","Port to IP"],1,4),
 ("UDP is preferred when:",["Reliability is critical","Low latency matters more than reliability","File transfer","Email"],1,4),
 ("CRC is used for:",["Routing","Error detection","Encryption","Compression"],1,2),
 ("Which layer handles end-to-end delivery?",["Physical","Data Link","Transport","Session"],2,4),
],
'MCA-105':[
 ("A process in 'ready' state is:",["Waiting for I/O","Waiting for CPU","Terminated","Running"],1,1),
 ("FCFS scheduling can cause:",["Starvation of long jobs","Convoy effect","Deadlock","Thrashing"],1,1),
 ("Semaphore wait() operation is also called:",["V operation","P operation","Signal","Yield"],1,2),
 ("Deadlock requires which condition?",["Mutual exclusion","Preemption","Sharing","Virtual memory"],0,2),
 ("Page fault occurs when:",["Page is in RAM","Page is not in main memory","Disk is full","CPU is idle"],1,3),
 ("Thrashing means:",["High CPU use","Excessive paging, low CPU use","Disk crash","Process starvation"],1,3),
 ("Inode in Linux stores:",["File name only","File metadata","Directory path","User password"],1,4),
 ("chmod 755 gives owner:",["Read only","Read, write, execute","Execute only","No permission"],1,4),
 ("Round Robin scheduling uses:",["Priority","Time quantum","Shortest job","Longest job"],1,1),
 ("Banker's algorithm is used for:",["Deadlock avoidance","Deadlock detection only","Paging","Scheduling"],0,2),
],
'MCA-107':[
 ("A primary key must be:",["Nullable","Unique and not null","Duplicate","Foreign"],1,1),
 ("Which normal form removes partial dependency?",["1NF","2NF","3NF","BCNF"],1,2),
 ("ACID 'A' stands for:",["Availability","Atomicity","Accuracy","Access"],1,3),
 ("Which SQL command removes a table structure?",["DELETE","TRUNCATE","DROP","REMOVE"],2,1),
 ("A foreign key references:",["Its own table only","Primary key of another table","Index","View"],1,1),
 ("Two-phase locking guarantees:",["Deadlock freedom","Serializability","No waiting","Atomicity"],1,3),
 ("In ER model, a diamond represents:",["Entity","Attribute","Relationship","Key"],2,1),
 ("B+ tree is mainly used for:",["Sorting only","Indexing","Hashing","Compression"],1,4),
 ("Which isolation issue is prevented by strict 2PL?",["Dirty read","Lost update only","Phantom only","None"],0,3),
 ("GRANT is a ___ command.",["DDL","DML","DCL","TCL"],2,1),
],
'MCA-109':[
 ("Which keyword creates an object in Java?",["class","new","this","static"],1,1),
 ("JVM stands for:",["Java Variable Machine","Java Virtual Machine","Java Verified Module","Joint Virtual Machine"],1,1),
 ("Method overloading is decided at:",["Run time","Compile time","Class loading","Garbage collection"],1,1),
 ("Which is not a Java primitive?",["int","boolean","String","char"],2,1),
 ("try block must be followed by:",["finally only","catch or finally","throw","throws"],1,2),
 ("Which interface is used to create a thread?",["Runnable","Serializable","Comparable","Cloneable"],0,2),
 ("ArrayList is in which package?",["java.io","java.util","java.net","java.awt"],1,2),
 ("JDBC is used for:",["Networking","Database connectivity","GUI","Threading"],1,4),
 ("Which feature was added in Java 8?",["Generics","Lambda expressions","Enums","Annotations"],1,4),
 ("An abstract class:",["Cannot be subclassed","Cannot be instantiated directly","Has only static methods","Is final"],1,1),
],
'MCA-102':[
 ("Time complexity of binary search is:",["O(n)","O(log n)","O(n log n)","O(1)"],1,1),
 ("Which data structure uses LIFO?",["Queue","Stack","Tree","Graph"],1,1),
 ("In a BST, inorder traversal gives:",["Random order","Sorted order","Reverse order","Level order"],1,3),
 ("Queue follows:",["LIFO","FIFO","Priority only","Random"],1,1),
 ("Hashing collision can be resolved by:",["Chaining","Sorting","Traversing","Balancing"],0,4),
 ("Height of a balanced binary tree with n nodes is about:",["n","log n","n^2","sqrt(n)"],1,3),
 ("Which sorting is average O(n log n)?",["Bubble","Insertion","Merge sort","Selection"],2,2),
 ("A linked list node contains:",["Only data","Data and link","Only link","Index"],1,1),
 ("BFS uses which structure?",["Stack","Queue","Heap","Set"],1,3),
 ("AVL tree balance factor allowed values:",["-1,0,1","0,1,2","Any","-2..2"],0,3),
],
}

def make_mcqs(subject, all_subjects, target=110):
    code=subject['code']; out=[]
    for q,opts,ans,unit in CORE.get(code,[]):
        out.append({'q':q,'options':opts,'answer':ans,'unit':unit,'topic':'Core concept',
                    'explanation':f"Correct answer: {opts[ans]}. Revise this core concept of {subject['name']} (Unit {unit}) point-wise for the exam."})
    tops=[(u['n'],t['t']) for u in subject['units'] for t in u['topics']]
    other=[t['t'] for s in all_subjects if s['code']!=code for u in s['units'] for t in u['topics']]
    random.shuffle(tops)
    i=0
    while len(out)<target and tops:
        unit,topic=tops[i%len(tops)]; variant=(i//max(1,len(tops)))%4 if i>=len(tops) else i%4
        distract=random.sample(other,3)
        if variant==0:
            q=f"In {subject['name']} ({code}), which of the following is a syllabus topic of Unit {unit}?"
            opts=distract+[topic]; ans=3
            expl=f"'{topic}' is listed in Unit {unit} of {code} {subject['name']} in the syllabus."
        elif variant==1:
            q=f"'{topic}' is studied in which unit of {subject['name']} ({code})?"
            opts=['Unit I','Unit II','Unit III','Unit IV']; ans=unit-1
            expl=f"'{topic}' belongs to Unit {unit} of {code}."
        elif variant==2:
            same=[t for (u,t) in tops if u==unit and t!=topic]
            wrong=random.sample(other,2)
            correct2=random.choice(same) if same else topic
            q=f"Which pair of topics both belong to Unit {unit} of {subject['name']}?"
            opts=[f"{topic} and {wrong[0]}", f"{wrong[0]} and {wrong[1]}", f"{topic} and {correct2}", f"{wrong[1]} and {topic}"]
            ans=2; expl=f"Both '{topic}' and '{correct2}' are Unit {unit} topics of {code}."
        else:
            q=f"For the exam, '{topic}' should be prepared as part of which subject?"
            others=random.sample([s for s in all_subjects if s['code']!=code],3)
            opts=[s['name'] for s in others]+[subject['name']]; ans=3
            expl=f"'{topic}' is a Unit {unit} topic of {code} {subject['name']}."
        # shuffle options keeping answer
        paired=list(enumerate(opts)); random.shuffle(paired)
        new_opts=[o for _,o in paired]; new_ans=[j for j,(orig,_) in enumerate(paired) if orig==ans][0]
        out.append({'q':q,'options':new_opts,'answer':new_ans,'unit':unit,'topic':topic,'explanation':expl})
        i+=1
        if i>target*3: break
    return out

def main():
    syllabus=sys.argv[1]
    subjects=parse_syllabus(pdf_text(syllabus))
    assert len(subjects)==50, f"expected 50 subjects, got {len(subjects)}: {[s['code'] for s in subjects]}"
    by={s['code']:s for s in subjects}
    pyqs={}
    if len(sys.argv)>=5:
        pyqs['MCA-103']=parse_pyq_cn(pdf_text(sys.argv[2]),'Previous-year question (extracted from Computer Networks answer PDF)')
        pyqs['MCA-105']=parse_pyq_numbered(pdf_text(sys.argv[3]),'Previous-year question (extracted from Operating System answer PDF)')
        pyqs['MCA-107']=parse_pyq_numbered(pdf_text(sys.argv[4]),'Previous-year question (extracted from DBMS answer PDF)')
    pyqs['MCA-101']=generated_pyqs(by['MCA-101'])
    pyqs['MCA-109']=generated_pyqs(by['MCA-109'])
    mock_codes=['MCA-101','MCA-103','MCA-105','MCA-107','MCA-109','MCA-102']
    mcqs={c:make_mcqs(by[c],subjects) for c in mock_codes}
    data={'subjects':subjects,'pyqs':pyqs,'mcqs':mcqs,'mockCodes':mock_codes,
          'meta':{'source':'GGSIPU MCA syllabus PDF (scheme + detailed sections) and Sem-1 PYQ answer PDFs',
                  'note':'Topic notes are structured study notes generated from syllabus topic text; DS/Java PYQs are PYQ-style generated from syllabus topics.'}}
    os.makedirs('public',exist_ok=True)
    with open('public/content.json','w') as f: json.dump(data,f,ensure_ascii=False,separators=(',',':'))
    from collections import Counter
    print('subjects',len(subjects),Counter(s['sem'] for s in subjects))
    print('topics',sum(len(u['topics']) for s in subjects for u in s['units']))
    for s in subjects:
        if not s['units'] or sum(len(u['topics']) for u in s['units'])<8:
            print('LOW TOPICS',s['code'],s['name'],[len(u['topics']) for u in s['units']])
    print('pyqs',{k:len(v) for k,v in pyqs.items()})
    print('mcqs',{k:len(v) for k,v in mcqs.items()})
    print('size KB',os.path.getsize('public/content.json')//1024)

if __name__=='__main__': main()
