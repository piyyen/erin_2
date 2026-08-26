import hashlib
import hmac
import os
import secrets
from datetime import datetime
from pathlib import Path
from typing import Any
from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
try:
    from supabase import Client, create_client
except ModuleNotFoundError:
    Client = Any
    create_client = None
BASE_DIR = Path(__file__).resolve().parent.parent
DIST_DIR = BASE_DIR / 'dist'
SUPABASE_URL = os.getenv('SUPABASE_URL', '').strip()
SUPABASE_ANON_KEY = os.getenv('SUPABASE_ANON_KEY', '').strip()
def get_supabase() -> Client:
    if create_client is None:
        raise HTTPException(
            status_code=503,
            detail='저장소 연결 도구를 준비 중입니다. 잠시 후 다시 시도해 주세요.',
        )
    if not SUPABASE_URL or not SUPABASE_ANON_KEY:
        raise HTTPException(
            status_code=503,
            detail='저장소 연결 정보가 설정되지 않았습니다. 관리자에게 문의해 주세요.',
        )
    return create_client(SUPABASE_URL, SUPABASE_ANON_KEY)
def hash_password(password: str, salt: str | None = None):
    used_salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac('sha256', password.encode(), used_salt.encode(), 120_000).hex()
    return used_salt, digest
def db_error(message: str, exc: Exception):
    raise HTTPException(status_code=503, detail=message) from exc
app = FastAPI()
class Credentials(BaseModel):
    nickname: str = Field(min_length=2, max_length=20)
    password: str = Field(min_length=4, max_length=100)
class RecordCreate(BaseModel):
    spent_on: str
    item_name: str = Field(min_length=1, max_length=80)
    amount: int = Field(gt=0)
    note: str = Field(default='', max_length=120)
    record_type: str = Field(default='expense', pattern='^(expense|income)$')
def require_user(authorization: str | None) -> dict[str, Any]:
    if not authorization or not authorization.startswith('Bearer '):
        raise HTTPException(status_code=401, detail='로그인이 필요합니다.')
    token = authorization.removeprefix('Bearer ').strip()
    try:
        result = get_supabase().table('sessions').select('user_id, users(id, nickname)').eq('token', token).limit(1).execute()
    except Exception as exc:
        db_error('저장소에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.', exc)
    if not result.data:
        raise HTTPException(status_code=401, detail='로그인 정보가 만료되었습니다.')
    session = result.data[0]
    user = session.get('users')
    if isinstance(user, list):
        user = user[0] if user else None
    if not user:
        raise HTTPException(status_code=401, detail='로그인 정보를 확인할 수 없습니다.')
    return {'id': user['id'], 'nickname': user['nickname'], 'token': token}
@app.get('/api/health')
def health():
    configured = bool(SUPABASE_URL and SUPABASE_ANON_KEY)
    return {'ok': True, 'storage_configured': configured}
@app.post('/api/auth/register', status_code=201)
def register(credentials: Credentials):
    nickname = credentials.nickname.strip()
    if len(nickname) < 2:
        raise HTTPException(status_code=400, detail='별명은 2글자 이상 입력해 주세요.')
    salt, password_hash = hash_password(credentials.password)
    try:
        client = get_supabase()
        existing = client.table('users').select('id').ilike('nickname', nickname).limit(1).execute()
        if existing.data:
            raise HTTPException(status_code=409, detail='이미 사용 중인 별명입니다.')
        created = client.table('users').insert({
            'nickname': nickname,
            'password_salt': salt,
            'password_hash': password_hash,
        }).execute()
        if not created.data:
            raise HTTPException(status_code=500, detail='계정을 만들지 못했어요.')
        token = secrets.token_urlsafe(32)
        client.table('sessions').insert({'token': token, 'user_id': created.data[0]['id']}).execute()
    except HTTPException:
        raise
    except Exception as exc:
        db_error('계정을 만들지 못했어요. 저장소 설정을 확인해 주세요.', exc)
    return {'token': token, 'nickname': nickname}
@app.post('/api/auth/login')
def login(credentials: Credentials):
    try:
        result = get_supabase().table('users').select('id, nickname, password_salt, password_hash').ilike(
            'nickname', credentials.nickname.strip()
        ).limit(1).execute()
    except Exception as exc:
        db_error('저장소에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.', exc)
    if not result.data:
        raise HTTPException(status_code=401, detail='별명 또는 비밀번호가 올바르지 않습니다.')
    user = result.data[0]
    _, password_hash = hash_password(credentials.password, user['password_salt'])
    if not hmac.compare_digest(password_hash, user['password_hash']):
        raise HTTPException(status_code=401, detail='별명 또는 비밀번호가 올바르지 않습니다.')
    token = secrets.token_urlsafe(32)
    try:
        get_supabase().table('sessions').insert({'token': token, 'user_id': user['id']}).execute()
    except Exception as exc:
        db_error('로그인 정보를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', exc)
    return {'token': token, 'nickname': user['nickname']}
@app.delete('/api/auth/session')
def logout(authorization: str | None = Header(default=None)):
    if authorization and authorization.startswith('Bearer '):
        try:
            get_supabase().table('sessions').delete().eq('token', authorization.removeprefix('Bearer ').strip()).execute()
        except Exception:
            pass
    return {'ok': True}
@app.get('/api/records')
def list_records(authorization: str | None = Header(default=None)):
    user = require_user(authorization)
    try:
        result = get_supabase().table('spending_records').select(
            'id, spent_on, item_name, amount, note, record_type, created_at'
        ).eq('user_id', user['id']).order('spent_on', desc=True).order('id', desc=True).execute()
    except Exception as exc:
        db_error('기록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.', exc)
    return result.data
@app.post('/api/records', status_code=201)
def create_record(record: RecordCreate, authorization: str | None = Header(default=None)):
    user = require_user(authorization)
    try:
        datetime.strptime(record.spent_on, '%Y-%m-%d')
    except ValueError as exc:
        raise HTTPException(status_code=400, detail='날짜 형식이 올바르지 않습니다.') from exc
    try:
        result = get_supabase().table('spending_records').insert({
            'spent_on': record.spent_on,
            'item_name': record.item_name.strip(),
            'amount': record.amount,
            'note': record.note.strip(),
            'record_type': record.record_type,
            'user_id': user['id'],
        }).execute()
    except Exception as exc:
        db_error('기록을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', exc)
    if not result.data:
        raise HTTPException(status_code=500, detail='기록을 저장하지 못했어요.')
    return result.data[0]
@app.delete('/api/records/{record_id}')
def delete_record(record_id: int, authorization: str | None = Header(default=None)):
    user = require_user(authorization)
    try:
        result = get_supabase().table('spending_records').delete().eq('id', record_id).eq('user_id', user['id']).execute()
    except Exception as exc:
        db_error('기록을 삭제하지 못했어요. 잠시 후 다시 시도해 주세요.', exc)
    if not result.data:
        raise HTTPException(status_code=404, detail='기록을 찾을 수 없습니다.')
    return {'ok': True}
if DIST_DIR.exists():
    app.mount('/assets', StaticFiles(directory=DIST_DIR / 'assets'), name='assets')
@app.get('/{full_path:path}', include_in_schema=False)
def serve_frontend(full_path: str):
    index_file = DIST_DIR / 'index.html'
    if not index_file.exists():
        raise HTTPException(status_code=503, detail='화면 파일을 준비 중입니다.')
    requested_file = DIST_DIR / full_path
    if full_path and requested_file.is_file():
        return FileResponse(requested_file)
    return FileResponse(index_file)
