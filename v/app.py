from flask import Flask, render_template, request, session, redirect, url_for
from flask_socketio import SocketIO, emit, join_room, leave_room
from datetime import datetime
import random

app = Flask(__name__)
app.config['SECRET_KEY'] = 'chat_secret_key_2024'
socketio = SocketIO(app, cors_allowed_origins="*")

# In-memory storage
online_users = {}
message_history = []
MAX_HISTORY = 100

AVATAR_COLORS = [
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4',
    '#FECA57', '#FF9FF3', '#54A0FF', '#5F27CD',
    '#00D2D3', '#FF9F43', '#EE5A24', '#009432',
]

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/chat')
def chat():
    username = session.get('username')
    if not username:
        return redirect(url_for('index'))
    return render_template('chat.html', username=username)

@app.route('/join', methods=['POST'])
def join():
    username = request.form.get('username', '').strip()
    if not username or len(username) < 2 or len(username) > 20:
        return render_template('index.html', error="Username must be 2–20 characters.")
    session['username'] = username
    session['color'] = random.choice(AVATAR_COLORS)
    return redirect(url_for('chat'))

@socketio.on('connect')
def on_connect():
    username = session.get('username')
    color = session.get('color', '#4ECDC4')
    if not username:
        return False
    online_users[request.sid] = {'username': username, 'color': color}
    join_room('global')

    # Send history to new user
    emit('message_history', message_history)

    # Broadcast join notice
    emit('user_joined', {
        'username': username,
        'color': color,
        'users': list(online_users.values()),
        'timestamp': _now()
    }, to='global')

@socketio.on('disconnect')
def on_disconnect():
    user = online_users.pop(request.sid, None)
    if user:
        leave_room('global')
        emit('user_left', {
            'username': user['username'],
            'color': user['color'],
            'users': list(online_users.values()),
            'timestamp': _now()
        }, to='global')

@socketio.on('send_message')
def handle_message(data):
    user = online_users.get(request.sid)
    if not user:
        return
    text = data.get('text', '').strip()
    if not text or len(text) > 500:
        return

    msg = {
        'username': user['username'],
        'color': user['color'],
        'text': text,
        'timestamp': _now()
    }
    message_history.append(msg)
    if len(message_history) > MAX_HISTORY:
        message_history.pop(0)

    emit('new_message', msg, to='global')

@socketio.on('typing')
def handle_typing(data):
    user = online_users.get(request.sid)
    if user:
        emit('user_typing', {
            'username': user['username'],
            'typing': data.get('typing', False)
        }, to='global', include_self=False)

def _now():
    return datetime.now().strftime('%H:%M')

if __name__ == '__main__':
    socketio.run(app, debug=True, host='0.0.0.0', port=5000)
