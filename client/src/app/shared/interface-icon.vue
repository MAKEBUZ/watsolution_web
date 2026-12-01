<script setup lang="ts">
import { computed } from 'vue';
import { FileText, Clock, TriangleAlert, CircleCheck, Bell, Landmark, Hash, MapPin, Mail, Smartphone, Globe, UserRound, Building2, Bot, Phone, ClipboardList, Droplet, ChartColumn, CreditCard, TrendingUp, MessageCircle, Files, Lock, Eye, Pencil, RefreshCw, Ban, Trash2, Scale, LockKeyhole, Database, Users, KeyRound, Shield, Save, GraduationCap, FolderOpen, Receipt, Triangle, TrendingDown, Plug, X } from 'lucide-vue-next';
const props = defineProps<{ name: string }>();
const icons = { 'file-text':FileText, clock:Clock, 'alert-triangle':TriangleAlert, 'circle-check':CircleCheck, bell:Bell, landmark:Landmark, hash:Hash, 'map-pin':MapPin, mail:Mail, smartphone:Smartphone, globe:Globe, user:UserRound, building:Building2, bot:Bot, phone:Phone, clipboard:ClipboardList, droplet:Droplet, chart:ChartColumn, 'credit-card':CreditCard, 'trending-up':TrendingUp, message:MessageCircle, files:Files, lock:Lock, eye:Eye, pencil:Pencil, refresh:RefreshCw, ban:Ban, trash:Trash2, scale:Scale, 'lock-keyhole':LockKeyhole, database:Database, users:Users, key:KeyRound, shield:Shield, save:Save, 'graduation-cap':GraduationCap, folder:FolderOpen, receipt:Receipt, 'triangle-up':Triangle, 'triangle-down':Triangle, 'trending-down':TrendingDown, plug:Plug, x:X };
const icon = computed(() => icons[props.name] ?? FileText);
</script>
<template><component :is="icon" class="interface-icon" :class="{ 'interface-icon--down': name === 'triangle-down' }" width="1em" height="1em" aria-hidden="true" /></template>
<style scoped>.interface-icon{display:inline-block;vertical-align:-.15em;flex-shrink:0;stroke:currentColor}.interface-icon--down{transform:rotate(180deg)}</style>
