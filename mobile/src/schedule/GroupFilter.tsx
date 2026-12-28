import {useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import type {Group} from '../api/groups';
import {Field,ui,usePalette} from './controls';

export function GroupFilter({groups,value,change}:{groups:Group[];value?:string;change:(name:string)=>void}) {
	const [expanded,toggle]=useState(false);
	const c=usePalette();
	if (!groups.length) return null;
	return <View style={{gap:8}}>
		<Field title="Group" value={value || 'All teams'} onPress={()=>toggle(!expanded)}/>
		{expanded && <View style={{backgroundColor:c.surface,paddingHorizontal:14,borderRadius:14}}>
			{['',...groups.map(g=>g.name)].map(name=><Pressable key={name} accessibilityRole="radio"
				accessibilityState={{checked:name===(value??'')}} onPress={()=>{change(name);toggle(false);}}
				style={{minHeight:46,justifyContent:'center'}}>
				<Text style={[ui.body,{color:name===(value??'')?c.action:c.text}]}>{name || 'All teams'}</Text>
			</Pressable>)}
		</View>}
	</View>;
}
