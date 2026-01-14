/**
 * 우리 반 마음 소리 회의 - 앱 로직
 * Supabase 연동 및 사용자 인터랙션 처리 
 */

// [중요] 여기에 선생님의 Supabase 정보를 입력하세요!
var SUPABASE_URL = 'https://tavdszcyslaluwcpmvwf.supabase.co';
var SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRhdmRzemN5c2xhbHV3Y3BtdndmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjgzNDA2NDgsImV4cCI6MjA4MzkxNjY0OH0.oirXZZAxQIyeIp6XoYbE8kM4LoHA2KQGws0pGdtxLi8';

// Supabase 클라이언트 변수 (초기화는 아래에서 진행)
var supabaseClient = null;

try {
    // Supabase 라이브러리가 로드되었는지 확인 후 초기화
    if (typeof supabase !== 'undefined') {
        supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    } else {
        console.error("Supabase 라이브러리가 로드되지 않았습니다.");
    }
} catch (e) {
    console.error("Supabase 초기화 중 에러:", e);
}

var currentUser = null;

/**
 * 데이터베이스 연결 및 스키마 자가 진단 (400/404 에러 원인 파악)
 */
async function checkDatabaseConnection() {
    console.log("🔍 데이터베이스 연결 및 스키마 점검 시작...");

    // 1. 학생(students) 테이블 확인
    const { error: studentErr } = await supabaseClient.from('students').select('id').limit(1);
    if (studentErr) {
        console.error("❌ students 테이블 점검 실패:", studentErr.message);
    } else {
        console.log("✅ students 테이블 연결 확인");
    }

    // 2. 의견(feedback) 테이블 및 필수 컬럼 확인
    const { error: feedbackErr } = await supabaseClient.from('feedback').select('likes, session, meeting_date').limit(1);
    if (feedbackErr) {
        console.warn("⚠️ feedback 테이블 점검 실패 (컬럼 누락 의심):", feedbackErr.message);
        console.info("💡 해결 방법: feedback 테이블에 likes(int8), session(int8), meeting_date(text) 컬럼을 추가해야 합니다.");
    } else {
        console.log("✅ feedback 테이블 및 컬럼(likes, session, meeting_date) 확인");
    }

    // 3. 학급 상태(class_status) 테이블 확인
    const { error: statusErr } = await supabaseClient.from('class_status').select('*').limit(1);
    if (statusErr) {
        if (statusErr.code === 'PGRST116' || statusErr.status === 404) {
            console.error("❌ class_status 테이블이 존재하지 않습니다. (404 Error)");
            console.info("💡 해결 방법: SQL Editor에서 class_status 테이블을 생성해야 합니다.");
        } else {
            console.error("❌ class_status 테이블 점검 오류:", statusErr.message);
        }
    } else {
        console.log("✅ class_status 테이블 연결 확인");
    }
}

/**
 * 시스템 초기화: 데이터가 하나도 없을 때 '선생님' 계정을 생성합니다.
 */
async function initializeSystem() {
    if (!supabaseClient) {
        alert("Supabase 클라이언트가 초기화되지 않았습니다. URL과 Key를 확인해 주세요.");
        return;
    }

    // 자가 진단 결과도 함께 출력
    await checkDatabaseConnection();

    if (!confirm("시스템을 초기화하고 '선생님' 관리자 계정을 생성할까요?")) return;

    try {
        const { data: existing, error: checkError } = await supabaseClient
            .from('students')
            .select('id')
            .eq('name', '선생님')
            .maybeSingle();

        if (checkError) throw checkError;

        if (existing) {
            alert("이미 '선생님' 계정이 존재합니다. 관리자 로그인을 이용해 주세요.");
            return;
        }

        const { error: insertError } = await supabaseClient.from('students').insert([
            { name: '선생님', pin_number: '1234', is_admin: true }
        ]);

        if (insertError) throw insertError;

        alert("관리자 계정(선생님 / 1234)이 성공적으로 생성되었습니다! 🎉");
    } catch (err) {
        console.error("초기화 중 오류 발생:", err);
        alert("초기화 실패: " + (err.message || "연결 상태를 확인해 주세요."));
    }
}

/**
 * 로그인 기능 확장: 관리자 여부 및 PIN 변경 필요 여부 확인
 */
async function login() {
    const name = document.getElementById('user-name').value.trim();
    const pin = document.getElementById('user-pin').value.trim();

    if (!name || !pin) {
        alert("이름과 PIN 번호를 모두 입력해주세요!");
        return;
    }

    const { data, error } = await supabaseClient
        .from('students')
        .select('*')
        .eq('name', name)
        .eq('pin_number', pin)
        .single();

    if (data) {
        currentUser = data;

        // 1. PIN 번호가 1234인 경우 변경 모달 표시 (선생님 제외)
        if (pin === '1234' && name !== '선생님') {
            document.getElementById('pin-change-modal').classList.remove('hidden');
        }

        // 2. 관리자(is_admin)인 경우 관리자 버튼 표시
        if (data.is_admin) {
            document.getElementById('admin-toggle-btn').classList.remove('hidden');
        }

        // 화면 전환
        document.getElementById('login-section').classList.add('hidden');
        document.getElementById('main-section').classList.remove('hidden');
        document.getElementById('welcome-msg').innerText = `👋 ${name}님, 반갑습니다!`;

        // 데이터 및 UI 초기 로드
        onLoginSuccess();
    } else {
        alert("이름이나 비밀번호가 일치하지 않습니다. Supabase에 데이터가 있는지 확인해 주세요.");
    }
}

/**
 * 비밀번호(PIN) 변경 기능
 */
async function updateUserPin() {
    const newPin = document.getElementById('new-pin').value.trim();

    if (newPin.length !== 4 || isNaN(newPin)) {
        alert("PIN 번호는 숫자 4자리로 입력해 주세요!");
        return;
    }

    const { error } = await supabaseClient
        .from('students')
        .update({ pin_number: newPin })
        .eq('id', currentUser.id);

    if (!error) {
        alert("비밀번호가 안전하게 변경되었습니다!");
        document.getElementById('pin-change-modal').classList.add('hidden');
        currentUser.pin_number = newPin;
    } else {
        alert("변경 실패: " + error.message);
    }
}

/**
 * 오늘 날짜를 기본값으로 설정
 */
function setDefaultDate() {
    const today = new Date().toISOString().split('T')[0];
    const dateInput = document.getElementById('meeting-date');
    if (dateInput) dateInput.value = today;
}

// 3단 레이아웃에서는 모든 작성 칸이 노출되므로 이 함수는 더 이상 필요하지 않습니다.

/**
 * 의견 제출 기능: 유형(type)을 매개변수로 받아 해당 칸의 내용만 저장
 */
async function submitFeedback(type) {
    const contentId = `content-${type}`;
    const content = document.getElementById(contentId).value.trim();
    const session = document.getElementById('meeting-session').value;
    const date = document.getElementById('meeting-date').value;

    if (!content) {
        alert("내용을 입력해주세요!");
        return;
    }

    const typeText = { 'good': '좋았던 일', 'bad': '아쉬웠던 일', 'wish': '바라는 일' };
    if (!confirm(`[${session}회차] ${typeText[type]} 작성을 이대로 보낼까요?`)) {
        return;
    }

    let finalTargetId = null;
    let finalCategory = null;

    if (type === 'bad') {
        const target = document.getElementById('target-student').value;
        finalCategory = document.getElementById('bad-category').value;
        finalTargetId = (target !== 'all' && target !== "") ? target : null;
    }

    const { error } = await supabaseClient.from('feedback').insert([{
        writer_id: currentUser.id,
        type: type,
        content: content,
        target_id: finalTargetId,
        category: finalCategory,
        session: parseInt(session),
        meeting_date: date
    }]);

    if (!error) {
        alert("성공적으로 저장되었습니다! 😊");
        document.getElementById(contentId).value = "";
        refreshDashboard();
    } else {
        console.error("저장 실패 상세 원인:", error);
        alert(`저장 실패: ${error.message}\n(도움말: ${error.hint || '데이터 형식을 확인해주세요.'})`);
    }
}

/**
 * 로그인 성공 시 호출되는 초기화 함수
 */
function onLoginSuccess() {
    setDefaultDate();
    loadStudentList(); // 3단 레이아웃용 지목 대상 로드
    refreshDashboard(); // 대시보드 즉시 로드
    loadClassStatus(); // 학급 목표 로드
}

/**
 * 대시보드 새로고침 (필터 적용)
 */
function refreshDashboard() {
    loadMyFeedback();
    loadPublicFeedback();
}

/**
 * 내 의견 불러오기 (3단 분류 적용)
 */
async function loadMyFeedback() {
    if (!currentUser) return;
    const sessionFilter = document.getElementById('filter-session').value;

    try {
        let query = supabaseClient
            .from('feedback')
            .select(`*, target:students!target_id(name)`)
            .eq('writer_id', currentUser.id);

        if (sessionFilter !== 'all') {
            query = query.eq('session', parseInt(sessionFilter));
        }

        const { data, error } = await query.order('created_at', { ascending: false });

        const list = data || [];
        // 유형별로 나누어서 각각의 칸에 렌더링
        renderFeedbackList('my-good-list', list.filter(f => f.type === 'good'));
        renderFeedbackList('my-bad-list', list.filter(f => f.type === 'bad'));
        renderFeedbackList('my-wish-list', list.filter(f => f.type === 'wish'));

        if (error) console.error("내 의견 로드 실패:", error.message);
    } catch (e) {
        console.error("loadMyFeedback 도중 치명적 오류:", e);
    }
}

/**
 * 공개 의견 불러오기 (3단 분류 적용 - 아쉬운 점 포함)
 */
async function loadPublicFeedback() {
    const sessionFilter = document.getElementById('filter-session').value;

    try {
        let query = supabaseClient
            .from('feedback')
            .select(`*, writer:students!writer_id(name)`)
            .in('type', ['good', 'bad', 'wish']); // bad 추가

        if (sessionFilter !== 'all') {
            query = query.eq('session', parseInt(sessionFilter));
        }

        const { data, error } = await query.order('created_at', { ascending: false });

        const list = data || [];
        // 유형별로 나누어서 각각의 칸에 렌더링
        renderFeedbackList('public-good-list', list.filter(f => f.type === 'good'), true);
        renderFeedbackList('public-bad-list', list.filter(f => f.type === 'bad'), true); // 이제 공개됨
        renderFeedbackList('public-wish-list', list.filter(f => f.type === 'wish'), true);

        if (error) console.error("공개 의견 로드 실패:", error.message);
    } catch (e) {
        console.error("loadPublicFeedback 도중 치명적 오류:", e);
    }
}

/**
 * 학생 목록 불러오기 (대상 선택용)
 */
async function loadStudentList() {
    try {
        const select = document.getElementById('target-student');
        if (!select) return;

        const { data, error } = await supabaseClient.from('students').select('id, name').order('name');
        if (error) throw error;

        select.innerHTML = '<option value="">친구 선택...</option>';
        const allOpt = document.createElement('option');
        allOpt.value = "all";
        allOpt.text = "👥 우리 반 전체";
        select.add(allOpt);

        data.forEach(s => {
            // 본인이 아니고 관리자가 아닌 친구들만 지목 대상으로 표시
            if (currentUser && s.id !== currentUser.id && !s.is_admin) {
                const opt = document.createElement('option');
                opt.value = s.id;
                opt.text = `👤 ${s.name}`;
                select.add(opt);
            }
        });
    } catch (err) {
        console.error("대상 목록 로딩 오류:", err);
    }
}

// 중복 정의된 onLoginSuccess를 제거했습니다.

/**
 * 피드백 목록을 카드 형태로 렌더링
 */
function renderFeedbackList(elementId, list, isPublic = false) {
    const container = document.getElementById(elementId);
    if (!container) return;

    if (!list || list.length === 0) {
        container.innerHTML = `<p class="empty-msg">${isPublic ? '함께 나눌 의견이 아직 없네요.' : '아직 작성한 의견이 없어요.'}</p>`;
        return;
    }

    const typeIcons = { 'good': '😊', 'bad': '😢', 'wish': '✨' };
    const typeNames = { 'good': '좋았던 일', 'bad': '아쉬웠던 일', 'wish': '바라는 일' };

    container.innerHTML = list.map(f => {
        let targetText = '-';
        if (f.type === 'bad') {
            // [중요] 공개 대시보드(isPublic=true)일 때는 특정 학생 지목을 숨깁니다.
            if (isPublic) {
                targetText = f.target_id ? '👤 [비공개]' : '👥 우리 반 전체';
            } else {
                if (!f.target_id) targetText = '👥 우리 반 전체';
                else targetText = f.target?.name || '정보없음';
            }
        }

        return `
        <div class="feedback-card ${f.type}">
            <div class="card-header">
                <span class="icon">${typeIcons[f.type]}</span>
                <span class="type-name">${typeNames[f.type]}</span>
                <span class="date">${f.meeting_date || new Date(f.created_at).toLocaleDateString()} (${f.session}회차)</span>
            </div>
            <div class="card-content">${f.content}</div>
            <div class="like-section" style="display:flex; justify-content:space-between; align-items:center;">
                <button class="like-btn" onclick="handleLike('${f.id}', this)">
                    ❤️ <span>${f.likes || 0}</span>
                </button>
                ${f.type === 'bad' ? `<span style="font-size:0.75rem; color:var(--text-muted)">지목: ${targetText}</span>` : ''}
            </div>
            ${f.type === 'bad' && f.category ? `<div class="card-footer" style="margin-top:8px">항목: ${f.category}</div>` : ''}
            ${isPublic ? `<div class="card-footer">작성자: ${f.writer?.name || '익명'}</div>` : ''}
        </div>
    `;
    }).join('');
}

/**
 * 공감(좋아요) 처리 및 화면 전체 실시간 연동
 */
async function handleLike(id, btn) {
    if (btn.classList.contains('active')) return;

    // 1. 화면에 있는 동일한 ID를 가진 모든 공감 버튼 버튼 활성화 및 숫자 증가
    // (내 의견과 공개 의견 양쪽에 있을 수 있으므로 모두 찾아 업데이트)
    const allButtons = document.querySelectorAll(`button[onclick*="'${id}'"]`);
    allButtons.forEach(b => {
        b.classList.add('active');
        const span = b.querySelector('span');
        if (span) span.innerText = parseInt(span.innerText) + 1;
    });

    // 2. DB 업데이트 (RPC 시도 후 실패 시 수동 업데이트)
    try {
        const { error: rpcError } = await supabaseClient.rpc('increment_likes', { row_id: id });

        // RPC가 실패하면 (예: SQL 함수를 아직 생성하지 않은 경우) 수동으로 업데이트
        if (rpcError) {
            console.warn("RPC 호출 실패, 수동 업데이트를 시도합니다:", rpcError.message);
            const { data: currentData } = await supabaseClient.from('feedback').select('likes').eq('id', id).single();
            const currentLikes = currentData ? (currentData.likes || 0) : 0;
            await supabaseClient.from('feedback').update({ likes: currentLikes + 1 }).eq('id', id);
        }
    } catch (e) {
        console.error("좋아요 DB 저장 중 예상치 못한 오류:", e);
    }
}

function renderVoteOptions(status) {
    const container = document.getElementById('vote-options');
    const options = [status.option1, status.option2, status.option3].filter(o => o);
    container.innerHTML = options.map((opt, idx) => `
        <button class="vote-option-btn" onclick="castVote(${idx + 1})">
            <span>${opt}</span> <span class="v-icon">👆</span>
        </button>`).join('');
}

async function castVote(choice) {
    if (!confirm("이 목표가 가장 마음에 드시나요?")) return;
    const { data: current } = await supabaseClient.from('class_status').select(`vote${choice}`).eq('id', 1).single();
    await supabaseClient.from('class_status').update({ [`vote${choice}`]: (current[`vote${choice}`] || 0) + 1 }).eq('id', 1);
    alert("투표 완료! ❤️");
    document.getElementById('active-vote-section').classList.add('hidden');
}

/**
 * 관리자 페이지 관련 기능들
 */
function openAdminPanel() {
    document.getElementById('main-section').classList.add('hidden');
    document.getElementById('admin-section').classList.remove('hidden');
    loadAdminStudents();
    loadAdminFeedback();
}

function switchTab(tabName) {
    document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
    document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));
    document.getElementById(`tab-${tabName}`).classList.remove('hidden');
    event.target.classList.add('active');
}

async function addStudent() {
    const name = document.getElementById('new-student-name').value.trim();
    if (!name) return;
    const { error } = await supabaseClient.from('students').insert([{ name, pin_number: '1234' }]);
    if (!error) {
        alert(`${name} 등록 완료!`);
        document.getElementById('new-student-name').value = "";
        loadAdminStudents();
    }
}

async function loadAdminStudents() {
    const { data } = await supabaseClient.from('students').select('*').order('name');
    const tbody = document.getElementById('student-list-body');
    tbody.innerHTML = "";
    data?.forEach(s => {
        if (s.is_admin) return; // 관리자는 학생 명단에서 숨김
        const statusClass = s.pin_number === '1234' ? 'status-default' : 'status-changed';
        const statusText = s.pin_number === '1234' ? '초기상태' : '변경완료';
        tbody.innerHTML += `<tr><td>${s.name}</td><td><span class="status-badge ${statusClass}">${statusText}</span></td>
            <td><button class="delete-btn" onclick="deleteStudent('${s.id}')">삭제</button></td></tr>`;
    });
    // 학생 목록이 바뀌면 작성 폼의 지목 대상 드롭다운도 함께 갱신
    loadStudentList();
}

async function deleteStudent(id) {
    if (confirm("이 학생이 작성한 모든 의견과 지목된 내역이 함께 삭제됩니다. 정말 삭제할까요?")) {
        try {
            // 1. 해당 학생과 관련된 모든 의견을 먼저 삭제 (외래키 제약 해결)
            await supabaseClient.from('feedback').delete().or(`writer_id.eq.${id},target_id.eq.${id}`);

            // 2. 학생 삭제
            const { error } = await supabaseClient.from('students').delete().eq('id', id);

            if (error) throw error;

            alert("성공적으로 삭제되었습니다.");
            loadAdminStudents();
        } catch (err) {
            console.error("학생 삭제 오류:", err);
            alert("삭제 실패: " + err.message);
        }
    }
}
async function loadClassStatus() {
    try {
        const { data, error } = await supabaseClient.from('class_status').select('*').eq('id', 1).maybeSingle();

        if (error) {
            console.info("class_status 테이블이 없거나 접근할 수 없습니다. DB 설정을 확인해주세요.");
            return;
        }

        if (!data) return;

        const banner = document.getElementById('class-goal-banner');
        if (data.final_goal) {
            banner.classList.remove('hidden');
            document.getElementById('current-goal-text').innerText = data.final_goal;
        } else {
            banner.classList.add('hidden');
        }

        const voteSection = document.getElementById('active-vote-section');
        if (data.active_vote) {
            voteSection.classList.remove('hidden');
            renderVoteOptions(data);
        } else {
            voteSection.classList.add('hidden');
        }

        if (currentUser && currentUser.is_admin) {
            renderAdminVoteStats(data);
        }
    } catch (err) {
        console.warn("목표 상태를 불러올 수 없습니다. 테이블이 생성되지 않았을 수 있습니다.");
    }
}

/**
 * [관리자] 모든 의견 로드
 */
async function loadAdminFeedback() {
    try {
        const { data, error } = await supabaseClient
            .from('feedback')
            .select('*, writer:students!writer_id(name), target:students!target_id(name)')
            .order('created_at', { ascending: false });

        if (error) {
            console.warn("관리자 의견 로드 실패(외래키 조인 오류):", error.message);
            const { data: simpleData } = await supabaseClient.from('feedback').select('*').order('created_at', { ascending: false });
            renderAdminData(simpleData || []);
        } else {
            renderAdminData(data || []);
        }
    } catch (err) {
        console.error("loadAdminFeedback 도중 오류:", err);
    }
}

function renderAdminData(data) {
    const tbody = document.getElementById('feedback-list-body');
    if (!tbody) return;
    tbody.innerHTML = (data.length === 0) ? "<tr><td colspan='5'>내역 없음</td></tr>" : "";
    const typeMap = { 'good': '😊 칭찬', 'bad': '😢 고쳐요', 'wish': '✨ 제안' };
    data.forEach(f => {
        let tName = f.target_id === 'all' ? '[학급 전체]' : (f.target?.name || '-');
        tbody.innerHTML += `<tr><td>${f.meeting_date || '-'}</td><td>${typeMap[f.type]}</td><td>${f.writer?.name || '-'}</td>
            <td>${f.content}</td><td>${tName} (${f.category || '-'})</td></tr>`;
    });
}

async function startVoting() {
    const o1 = document.getElementById('vote-cand-1').value.trim();
    const o2 = document.getElementById('vote-cand-2').value.trim();
    const o3 = document.getElementById('vote-cand-3').value.trim();
    if (!o1 || !o2 || !o3) return alert("후보 3개를 입력하세요!");
    await supabaseClient.from('class_status').update({ option1: o1, option2: o2, option3: o3, vote1: 0, vote2: 0, vote3: 0, active_vote: true }).eq('id', 1);
    alert("투표 시작!");
    loadClassStatus();
}

async function stopVoting() {
    await supabaseClient.from('class_status').update({ active_vote: false }).eq('id', 1);
    loadClassStatus();
}

function renderAdminVoteStats(status) {
    const container = document.getElementById('admin-vote-stats');
    if (container) container.innerHTML = `<p>1. ${status.option1}: ${status.vote1}표</p><p>2. ${status.option2}: ${status.vote2}표</p><p>3. ${status.option3}: ${status.vote3}표</p>`;
}

async function setWinnerAsGoal() {
    const { data: s } = await supabaseClient.from('class_status').select('*').eq('id', 1).single();
    let winner = s.vote1 >= s.vote2 && s.vote1 >= s.vote3 ? s.option1 : (s.vote2 >= s.vote3 ? s.option2 : s.option3);
    if (!confirm(`[${winner}] 확정할까요?`)) return;
    await supabaseClient.from('class_status').update({ final_goal: winner, active_vote: false }).eq('id', 1);
    alert("목표 확정!");
    loadClassStatus();
}

async function updateAdminProfile() {
    const n = document.getElementById('admin-name-edit').value.trim();
    const p = document.getElementById('admin-pin-edit').value.trim();
    if (!n) return alert("이름 필수!");
    const upd = { name: n };
    if (p) upd.pin_number = p;
    await supabaseClient.from('students').update(upd).eq('id', currentUser.id);
    alert("수정 완료! 다시 로그인하세요.");
    location.reload();
}
