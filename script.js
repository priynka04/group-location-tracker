let map;
let marker;
let memberMarkers = {}; // Stores markers by userUID: { uid1: marker1, uid2: marker2 }
let locationUpdateInterval = null; // For automatic updates
let currentGroupMembers = []; // Array of member UIDs in current group
let currentGroupCode = null;
const firebaseConfig = {
  apiKey: "AIzaSyBz3--k4uC-kLs3YzQCgf2rouby1H12CjI",
  authDomain: "group-location-tracker-04.firebaseapp.com",
  projectId: "group-location-tracker-04",
  storageBucket: "group-location-tracker-04.firebasestorage.app",
  messagingSenderId: "819069277810",
  appId: "1:819069277810:web:e0571447349bae61ffd4eb",
  measurementId: "G-NB8XMVW5N0"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();
const googleProvider = new firebase.auth.GoogleAuthProvider();

// ============================================
// DOM ELEMENTS
// ============================================
const authSection = document.getElementById('auth-section');
const appSection = document.getElementById('app-section');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const loginBtn = document.getElementById('login-btn');
const signupBtn = document.getElementById('signup-btn');
const logoutBtn = document.getElementById('logout-btn');
const authMessage = document.getElementById('auth-message');
const userEmailSpan = document.getElementById('user-email');
const createGroupBtn = document.getElementById('create-group-btn');
const joinGroupBtn = document.getElementById('join-group-btn');
const groupNameInput = document.getElementById('group-name');
const joinCodeInput = document.getElementById('join-code');
const groupMessage = document.getElementById('group-message');
const startLocationBtn = document.getElementById('start-location-btn');
const locationStatus = document.getElementById('location-status');

const toggleTheme = () => {
    const current = document.documentElement.getAttribute("data-theme");
    document.documentElement.setAttribute(
        "data-theme",
        current === "dark" ? "light" : "dark"
    );
};

const googleLoginBtn = document.getElementById('google-login-btn');

googleLoginBtn.addEventListener('click', () => {
    auth.signInWithPopup(googleProvider)
        .then((result) => {
            const user = result.user;
            console.log("Google login success:", user.email);

            // Optional: save user to Firestore
            db.collection('users').doc(user.uid).set({
                email: user.email,
                name: user.displayName,
                photo: user.photoURL,
                lastLogin: firebase.firestore.FieldValue.serverTimestamp()
            }, { merge: true });

        })
        .catch((error) => {
            console.error("Google login error:", error);
        });
});

// ============================================
// AUTHENTICATION FUNCTIONS
// ============================================

// Sign Up New User
signupBtn.addEventListener('click', async () => {
    const email = emailInput.value.trim();
    const password = passwordInput.value.trim();

    // 1️⃣ Check if fields are empty
    if (!email || !password) {
        authMessage.textContent = 'Please fill in all fields';
        authMessage.style.color = '#e53e3e';
        return;
    }

    // 2️⃣ Check password length
    if (password.length < 6) {
        authMessage.textContent = 'Password must be at least 6 characters';
        authMessage.style.color = '#e53e3e';
        return;
    }

    // 3️⃣ Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        authMessage.textContent = 'Invalid email format';
        authMessage.style.color = '#e53e3e';
        return;
    }

    // 4️⃣ Restrict to Gmail only
    if (!email.endsWith('@gmail.com')) {
        authMessage.textContent = 'Please use a valid Gmail address';
        authMessage.style.color = '#e53e3e';
        return;
    }

    try {
        // 5️⃣ Create user
        const userCredential = await auth.createUserWithEmailAndPassword(email, password);
        const user = userCredential.user;

        // 6️⃣ Send verification email
        await user.sendEmailVerification();

        authMessage.textContent = '✅ Account created! Please check your Gmail to verify.';
        authMessage.style.color = '#48bb78';

        // Optionally, clear the form
        emailInput.value = '';
        passwordInput.value = '';

    } catch (error) {
        authMessage.textContent = error.message;
        authMessage.style.color = '#e53e3e';
    }
});
const forgotPasswordBtn = document.getElementById('forgot-password-btn');

forgotPasswordBtn.addEventListener('click', () => {
    const email = emailInput.value.trim();
    if (!email) {
        authMessage.textContent = 'Please enter your email to reset password';
        authMessage.style.color = '#e53e3e';
        return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        authMessage.textContent = 'Invalid email format';
        authMessage.style.color = '#e53e3e';
        return;
    }

    auth.sendPasswordResetEmail(email)
        .then(() => {
            authMessage.textContent = 'Password reset email sent! Check your inbox.';
            authMessage.style.color = '#48bb78';
        })
        .catch((error) => {
            authMessage.textContent = error.message;
            authMessage.style.color = '#e53e3e';
        });
});

// Login Existing User
loginBtn.addEventListener('click', () => {
    const email = emailInput.value.trim();
    const password = passwordInput.value.trim();

    if (!email || !password) {
        authMessage.textContent = 'Please fill in all fields';
        return;
    }

    auth.signInWithEmailAndPassword(email, password)
    .then((userCredential) => {
        const user = userCredential.user;

        if (!user.emailVerified) {
            auth.signOut();
            authMessage.textContent =
                'Please verify your email before logging in.';
            authMessage.style.color = '#e53e3e';
            return;
        }

        authMessage.textContent = 'Login successful!';
        authMessage.style.color = '#48bb78';
    })
    .catch((error) => {
        authMessage.textContent = 'Invalid email or password';
        authMessage.style.color = '#e53e3e';
    });

});

// Logout User
logoutBtn.addEventListener('click', async () => {
    const user = auth.currentUser;

    // DELETE USER LOCATION FROM FIRESTORE
    if (user) {
        try {
            await db.collection('users').doc(user.uid).update({
                lat: firebase.firestore.FieldValue.delete(),
                lng: firebase.firestore.FieldValue.delete(),
                lastUpdated: firebase.firestore.FieldValue.delete()
            });
            console.log('Location data deleted from Firestore');
        } catch (error) {
            console.error('Error deleting location:', error);
        }
    }

    // STOP LOCATION SHARING
    if (locationInterval) {
        clearInterval(locationInterval);
        locationInterval = null;
        console.log('Stopped location sharing interval');
    }

    // STOP MEMBER TRACKING (only if function exists)
    if (typeof stopMemberTracking === "function") {
        stopMemberTracking();
    }

    // CLEAR CURRENT GROUP
    currentGroupCode = null;

    // LOG OUT
    auth.signOut()
        .then(() => {
            console.log('User logged out');
        })
        .catch((error) => {
            console.error('Logout error:', error);
        });
});

// ============================================
// AUTH STATE OBSERVER
// ============================================
// This automatically shows/hides sections based on login status
auth.onAuthStateChanged((user) => {
    if (user) {
        // User is logged in
        authSection.style.display = 'none';
        appSection.style.display = 'block';
        userEmailSpan.textContent = user.email;
        console.log('User is logged in:', user.email);
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    const lat = position.coords.latitude;
                    const lng = position.coords.longitude;
                    initMap(lat, lng); // Map now initializes immediately
                },
                (error) => {
                    console.error("Location error:", error);
                }
            );
        }
    } else {
        // User is logged out
        authSection.style.display = 'block';
        appSection.style.display = 'none';
        emailInput.value = '';
        passwordInput.value = '';
        authMessage.textContent = '';
        // 🆕 CLEAR ALL LOCATION TRACKING
        if (locationInterval) {
            clearInterval(locationInterval);
            locationInterval = null;
        }
        
        // 🆕 STOP MEMBER TRACKING
        stopMemberTracking();
        
        // 🆕 CLEAR CURRENT GROUP
        currentGroupCode = null;
        
        // 🆕 HIDE GROUP DISPLAY
        const groupDisplay = document.getElementById('current-group-display');
        if (groupDisplay) {
            groupDisplay.style.display = 'none';
        }
        // 🆕 RESET BUTTONS
        const startBtn = document.getElementById('start-location-btn');
        const stopBtn = document.getElementById('stop-location-btn');
        
        if (startBtn) startBtn.style.display = 'inline-block';
        if (stopBtn) stopBtn.style.display = 'none';
        
        // 🆕 DESTROY THE MAP COMPLETELY
        if (map) {
            map.remove(); // Leaflet method to completely remove the map
            map = null;
            marker = null;
            console.log('Map destroyed');
        }
        
        // 🆕 CLEAR LOCATION STATUS
        if (locationStatus) {
            locationStatus.textContent = '';
        }
        
        console.log('User is logged out - all tracking stopped');
    }
});
function generateInviteCode() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
}
createGroupBtn.addEventListener('click', async () => {
    createGroupBtn.classList.add('loading');
    createGroupBtn.disabled = true;
    const groupName = groupNameInput.value.trim();
    const user = auth.currentUser;

    if (!groupName) {
        groupMessage.textContent = 'Please enter a group name';
        groupMessage.style.color = '#e53e3e';
        return;
    }

    const inviteCode = generateInviteCode();

    try {
        await db.collection('groups').doc(inviteCode).set({
            name: groupName,
            inviteCode: inviteCode,
            members: [user.uid],
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        // 🆕 STORE THE GROUP CODE
        currentGroupCode = inviteCode;

        groupMessage.textContent = `✅ Group created! Invite Code: ${inviteCode}`;
        groupMessage.style.color = '#48bb78';
        groupNameInput.value = '';
        
        // 🆕 UPDATE UI TO SHOW ACTIVE GROUP
        document.getElementById('current-group-display').textContent = `Active Group: ${inviteCode}`;
        document.getElementById('current-group-display').style.display = 'block';
        
        startMemberTracking(inviteCode);
    } 
    catch (error) {
        console.error(error);
        groupMessage.textContent = 'Error creating group';
        groupMessage.style.color = '#e53e3e';
    }
});
joinGroupBtn.addEventListener('click', async () => {
    const inviteCode = joinCodeInput.value.trim().toUpperCase();
    const user = auth.currentUser;

    if (!inviteCode) {
        groupMessage.textContent = 'Please enter an invite code';
        groupMessage.style.color = '#e53e3e';
        return;
    }

    const groupRef = db.collection('groups').doc(inviteCode);

    try {
        await groupRef.update({
            members: firebase.firestore.FieldValue.arrayUnion(user.uid)
        });
        currentGroupCode = inviteCode;

        groupMessage.textContent = '✅ Joined group successfully!';
        groupMessage.style.color = '#48bb78';
        joinCodeInput.value = '';
        document.getElementById('current-group-display').textContent = `Active Group: ${inviteCode}`;
        document.getElementById('current-group-code').textContent = inviteCode;
        document.getElementById('current-group-display').style.display = 'block';

        
        startMemberTracking(inviteCode);
    } catch (error) {
        console.error(error);
        groupMessage.textContent = 'Invalid invite code';
        groupMessage.style.color = '#e53e3e';
    }
});
let locationInterval = null;

startLocationBtn.addEventListener('click', () => {
    if (!navigator.geolocation) {
        locationStatus.textContent = "Geolocation not supported";
        return;
    }

    // 🆕 CHECK IF USER IS IN A GROUP
    if (!currentGroupCode) {
        locationStatus.textContent = "⚠️ Please join a group first before sharing location";
        locationStatus.style.color = '#e53e3e';
        return;
    }

    locationStatus.textContent = "Starting location sharing...";
    locationStatus.style.color = '#333';
    startLocationBtn.style.display = 'none';
    stopLocationBtn.style.display = 'inline-block';

    locationInterval = setInterval(() => {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const user = auth.currentUser;
                if (!user) return;

                const lat = position.coords.latitude;
                const lng = position.coords.longitude;

                db.collection('users').doc(user.uid).set({
                    email: user.email,
                    lat: lat,
                    lng: lng,
                    lastUpdated: firebase.firestore.FieldValue.serverTimestamp()
                });

                initMap(lat, lng);

                locationStatus.textContent = `📍 Location updated (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
                
                // 🆕 ALSO TRIGGER MEMBER MARKER UPDATE
                if (currentGroupCode) {
                    updateMemberMarkers(currentGroupCode);
                }
            },
            (error) => {
                locationStatus.textContent = "Location permission denied";
                console.error(error);
            }
        );
    }, 5000);
});
// ============================================
// STOP LOCATION SHARING BUTTON
// ============================================
const stopLocationBtn = document.getElementById('stop-location-btn');

stopLocationBtn.addEventListener('click', async () => {

    // STOP LOCATION TRACKING INTERVAL
    if (locationInterval) {
        clearInterval(locationInterval);
        locationInterval = null;
    }

    // GET CURRENT USER
    const user = auth.currentUser;

    // DELETE USER'S LOCATION FROM FIRESTORE
    if (user) {
        try {
            await db.collection('users').doc(user.uid).update({
                lat: firebase.firestore.FieldValue.delete(),
                lng: firebase.firestore.FieldValue.delete(),
                lastUpdated: firebase.firestore.FieldValue.delete()
            });
            console.log('Location data deleted from Firestore');
        } catch (error) {
            console.error('Error deleting location:', error);
        }
    }

    // UPDATE UI
    locationStatus.textContent = '⏸️ Location sharing stopped';
    locationStatus.style.color = '#e53e3e';

    // TOGGLE BUTTONS
    startLocationBtn.style.display = 'inline-block';
    stopLocationBtn.style.display = 'none';

    console.log('Location sharing stopped by user');
});

function initMap(lat, lng) {
    
    if (!map) {
        map = L.map('map').setView([lat, lng], 15);

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors'
        }).addTo(map);

       marker = L.marker([lat, lng], {
            icon: L.icon({
                iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
                shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
                iconSize: [25, 41],
                iconAnchor: [12, 41],
                popupAnchor: [1, -34],
                shadowSize: [41, 41]
            })
        }).addTo(map)
            .bindPopup("<b>You are here!</b>")
            .openPopup();
    } else {
        marker.setLatLng([lat, lng]);
        map.setView([lat, lng]);
    }
}
// ============================================
// FETCH GROUP MEMBERS
// ============================================
async function fetchGroupMembers(inviteCode) {
    try {
        // Find the group by invite code
        const groupQuery = await db.collection('groups')
            .where('inviteCode', '==', inviteCode)
            .limit(1)
            .get();

        if (groupQuery.empty) {
            console.log('Group not found');
            return [];
        }

        // Get the members array from the group
        const groupData = groupQuery.docs[0].data();
        const members = groupData.members || [];
        
        console.log('Group members:', members);
        return members;
    } catch (error) {
        console.error('Error fetching group members:', error);
        return [];
    }
}
// ============================================
// FETCH USER LOCATION
// ============================================
async function fetchUserLocation(userUID) {
    try {
        const userDoc = await db.collection('users').doc(userUID).get();
        
        if (!userDoc.exists) {
            console.log(`User ${userUID} not found`);
            return null;
        }

        const userData = userDoc.data();
        
        // Check if user has location data
        if (!userData.lat || !userData.lng) {
            console.log(`User ${userData.email} has no location yet`);
            return null;
        }

        return {
            uid: userUID,
            lat: userData.lat,
            lng: userData.lng,
            email: userData.email || 'Unknown User'
        };
    } catch (error) {
        console.error(`Error fetching user ${userUID}:`, error);
        return null;
    }
}
// ============================================
// UPDATE ALL MEMBER MARKERS ON MAP
// ============================================
async function updateMemberMarkers(inviteCode) {
    // Get current user UID (don't show duplicate marker for yourself)
    const currentUser = auth.currentUser;
    if (!currentUser) return;

    // Fetch all members in the group
    const members = await fetchGroupMembers(inviteCode);
    currentGroupMembers = members;

    // Loop through each member
    for (const memberUID of members) {
        // Skip yourself (you already have your own marker)
        if (memberUID === currentUser.uid) {
            continue;
        }

        // Fetch this member's location
        const locationData = await fetchUserLocation(memberUID);

        // If they don't have a location, skip them
        if (!locationData) {
            // 🆕 REMOVE MARKER IF USER NO LONGER HAS LOCATION
            if (memberMarkers[memberUID]) {
                console.log(`Removing marker for ${memberUID} (no location data)`);
                map.removeLayer(memberMarkers[memberUID]);
                delete memberMarkers[memberUID];
            }
            continue;
        }

        // Check if this member already has a marker
        if (memberMarkers[memberUID]) {
            // UPDATE existing marker position
            memberMarkers[memberUID].setLatLng([locationData.lat, locationData.lng]);
            console.log(`Updated marker for ${locationData.email}`);
        } else {
            // CREATE new marker for this member
             console.log('🆕 Creating NEW marker for:', locationData.email);

            const newMarker = L.marker([locationData.lat, locationData.lng], {
                icon: L.icon({
                    iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-blue.png',
                    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
                    iconSize: [25, 41],
                    iconAnchor: [12, 41],
                    popupAnchor: [1, -34],
                    shadowSize: [41, 41]
                })
            }).addTo(map);

            // Add popup showing their email
            newMarker.bindPopup(`<b>${locationData.email}</b><br>Group Member`);

            // Store this marker so we can update it later
            memberMarkers[memberUID] = newMarker;
            console.log(`Created marker for ${locationData.email}`);
        }
    }

    // CLEANUP: Remove markers for users no longer in the group
    for (const uid in memberMarkers) {
        if (!members.includes(uid)) {
            map.removeLayer(memberMarkers[uid]);
            delete memberMarkers[uid];
            console.log(`Removed marker for user ${uid} (left group)`);
        }
    }
}
// ============================================
// START LIVE MEMBER TRACKING
// ============================================
function startMemberTracking(inviteCode) {
    // Stop any existing tracking first
    if (locationUpdateInterval) {
        clearInterval(locationUpdateInterval);
    }

    // Update immediately
    updateMemberMarkers(inviteCode);

    // Then update every 5 seconds
    locationUpdateInterval = setInterval(() => {
        updateMemberMarkers(inviteCode);
    }, 5000); // 5000 milliseconds = 5 seconds

    console.log('Started live member tracking');
}

// ============================================
// STOP LIVE MEMBER TRACKING
// ============================================
function stopMemberTracking() {
    if (locationUpdateInterval) {
        clearInterval(locationUpdateInterval);
        locationUpdateInterval = null;
    }

    // Remove all member markers from map
    for (const uid in memberMarkers) {
        map.removeLayer(memberMarkers[uid]);
    }
    memberMarkers = {};
    currentGroupMembers = [];

    console.log('Stopped member tracking and removed all markers');
}
// ============================================
// LEAVE GROUP BUTTON
// ============================================
const leaveGroupBtn = document.getElementById('leave-group-btn');

leaveGroupBtn.addEventListener('click', async () => {
    const user = auth.currentUser;
    
    if (!currentGroupCode) {
        groupMessage.textContent = '⚠️ You are not in any group';
        groupMessage.style.color = '#e53e3e';
        return;
    }

    try {
        // Remove user from group in Firestore
        const groupRef = db.collection('groups').doc(currentGroupCode);
        await groupRef.update({
            members: firebase.firestore.FieldValue.arrayRemove(user.uid)
        });
        // 🆕 DELETE USER'S LOCATION FROM FIRESTORE
        await db.collection('users').doc(user.uid).update({
            lat: firebase.firestore.FieldValue.delete(),
            lng: firebase.firestore.FieldValue.delete(),
            lastUpdated: firebase.firestore.FieldValue.delete()
        });
        console.log('Location data deleted from Firestore');
        if (locationInterval) {
            clearInterval(locationInterval);
            locationInterval = null;
        }
        // Stop tracking and remove markers
        stopMemberTracking();
        
        // Clear current group
        currentGroupCode = null;
        
        // Hide group display
        document.getElementById('current-group-display').style.display = 'none';
        // 🆕 RESET BUTTONS - SHOW START, HIDE STOP
        const startBtn = document.getElementById('start-location-btn');
        const stopBtn = document.getElementById('stop-location-btn');
        
        if (startBtn) startBtn.style.display = 'inline-block';
        if (stopBtn) stopBtn.style.display = 'none';
        
        // 🆕 CLEAR LOCATION STATUS
        const locStatus = document.getElementById('location-status');
        if (locStatus) locStatus.textContent = '';
        groupMessage.textContent = '✅ Left group successfully. You can join another group now.';
        groupMessage.style.color = '#48bb78';
        
        console.log('User left group and buttons reset');
        
    } catch (error) {
        console.error('Error leaving group:', error);
        groupMessage.textContent = 'Error leaving group';
        groupMessage.style.color = '#e53e3e';
    }
});
window.addEventListener("beforeunload", () => {
    if (locationInterval) {
        clearInterval(locationInterval);
    }
});
// Reduce update frequency when app is in background
let updateInterval = 5000;

document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        updateInterval = 30000; // 30 seconds when hidden
    } else {
        updateInterval = 5000; // 5 seconds when active
    }
});