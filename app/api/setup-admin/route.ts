import { createClient } from "@supabase/supabase-js"
import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"

/**
 * API para crear/resetear el usuario admin
 * GET /api/setup-admin
 * Crea el usuario admin con contraseña admin123 en usuarios_sistema
 */
export async function GET() {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json({ 
        success: false,
        error: "Supabase no configurado correctamente" 
      }, { status: 500 })
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })

    console.log('[Setup Admin] Generando hash para admin123...')
    
    // Generar hash bcrypt para admin123
    const password = 'admin123'
    const hashedPassword = await bcrypt.hash(password, 10)
    
    console.log('[Setup Admin] Hash generado:', hashedPassword.substring(0, 20) + '...')

    // Verificar si existe el usuario admin en usuarios_sistema
    const { data: existingUser, error: checkError } = await supabase
      .from('usuarios_sistema')
      .select('id, username, activo, password_hash')
      .eq('username', 'admin')
      .maybeSingle()

    if (checkError && checkError.code !== 'PGRST116') {
      // Error que no es "no rows found"
      console.error('[Setup Admin] Error verificando usuario:', checkError)
      return NextResponse.json({ 
        success: false, 
        error: 'Error verificando usuario: ' + checkError.message,
        code: checkError.code
      }, { status: 500 })
    }

    if (existingUser) {
      // Usuario existe - actualizar contraseña
      console.log('[Setup Admin] Usuario admin encontrado, actualizando contraseña...')
      console.log('[Setup Admin] Hash actual:', existingUser.password_hash?.substring(0, 20) + '...')
      
      const { error: updateError } = await supabase
        .from('usuarios_sistema')
        .update({ 
          password_hash: hashedPassword,
          activo: true 
        })
        .eq('username', 'admin')

      if (updateError) {
        console.error('[Setup Admin] Error actualizando:', updateError)
        return NextResponse.json({ 
          success: false, 
          error: 'Error actualizando contraseña: ' + updateError.message 
        }, { status: 500 })
      }

      // Verificar que se actualizó
      const { data: verifyUser } = await supabase
        .from('usuarios_sistema')
        .select('password_hash')
        .eq('username', 'admin')
        .single()

      console.log('[Setup Admin] Hash después de actualizar:', verifyUser?.password_hash?.substring(0, 20) + '...')

      return NextResponse.json({ 
        success: true, 
        message: '✅ Contraseña del usuario admin actualizada correctamente',
        credentials: {
          username: 'admin',
          password: 'admin123'
        },
        action: 'updated',
        hashPreview: hashedPassword.substring(0, 30) + '...'
      })
    } else {
      // Usuario no existe - crear nuevo
      console.log('[Setup Admin] Usuario admin no existe, creando...')
      
      const { data: newUser, error: insertError } = await supabase
        .from('usuarios_sistema')
        .insert({
          username: 'admin',
          email: 'admin@empresa.com',
          password_hash: hashedPassword,
          nombre: 'Administrador',
          apellidos: 'Sistema',
          activo: true
        })
        .select('id')
        .single()

      if (insertError) {
        console.error('[Setup Admin] Error creando usuario:', insertError)
        return NextResponse.json({ 
          success: false, 
          error: 'Error creando usuario: ' + insertError.message 
        }, { status: 500 })
      }

      // Intentar asignar rol admin
      try {
        const { data: adminRole } = await supabase
          .from('roles')
          .select('id')
          .eq('nombre', 'admin')
          .single()

        if (adminRole && newUser) {
          await supabase
            .from('usuarios_sistema_roles')
            .insert({
              usuario_id: newUser.id,
              rol_id: adminRole.id
            })
          console.log('[Setup Admin] Rol admin asignado')
        }
      } catch (roleError) {
        console.log('[Setup Admin] No se pudo asignar rol (tabla puede no existir)')
      }

      return NextResponse.json({ 
        success: true, 
        message: '✅ Usuario admin creado correctamente',
        credentials: {
          username: 'admin',
          password: 'admin123'
        },
        action: 'created'
      })
    }

  } catch (error: any) {
    console.error('[Setup Admin] Error general:', error)
    return NextResponse.json({
      success: false,
      error: error.message || 'Error desconocido',
      details: error.hint || error.details || 'Sin detalles adicionales'
    }, { status: 500 })
  }
}

export const dynamic = 'force-dynamic'
